// Item (Lost / Found report) routes.
// Mounted at /api/items

const express = require('express');
const mongoose = require('mongoose');

const Item = require('../models/item');
const { CATEGORIES, LOCATIONS } = require('../models/item');
const Claim = require('../models/claim');
const { requireStudent, requireUser } = require('../middleware/auth');
const { upload, removeUpload } = require('../middleware/upload');
const { validate, rejectObjects, escapeRegex } = require('../utils/validators');
const { ApiError, asyncHandler } = require('../middleware/error');

const router = express.Router();

const SORT_OPTIONS = {
    newest: { date: -1, createdAt: -1 },
    oldest: { date: 1, createdAt: 1 },
    name: { itemName: 1 },
    recent: { createdAt: -1 }
};

// Rules shared by create and update.
const ITEM_RULES = [
    { field: 'itemName', label: 'Item name', required: true, min: 3, max: 100 },
    { field: 'description', label: 'Description', required: true, min: 10, max: 1000 },
    {
        field: 'category',
        label: 'Category',
        required: true,
        type: 'enum',
        allowed: CATEGORIES
    },
    {
        field: 'type',
        label: 'Listing type',
        required: true,
        type: 'enum',
        allowed: ['Lost', 'Found']
    },
    { field: 'location', label: 'Location', required: true, max: 80 },
    { field: 'date', label: 'Date', required: true, type: 'date', notFuture: true },
    { field: 'contactEmail', label: 'Contact email', required: true, type: 'email' }
];

function canManage(item, req) {
    const ownerId = item.studentId ? item.studentId.toString() : '';
    const isOwner = ownerId === String(req.session.studentId || '');
    const isAdmin = Boolean(req.session.isAdmin);
    return isOwner || isAdmin;
}

/**
 * GET /api/items
 * Public listing with keyword search, filters, sorting and pagination.
 * Query: q, category, location, type, status, sort, page, limit
 */
router.get(
    '/',
    asyncHandler(async (req, res) => {
        const {
            q,
            category,
            location,
            type,
            status,
            sort = 'newest',
            page = '1',
            limit = '12'
        } = req.query;

        const filter = {};

        // Keyword search across the item name and description.
        if (q && String(q).trim()) {
            const pattern = new RegExp(escapeRegex(String(q).trim()), 'i');
            filter.$or = [{ itemName: pattern }, { description: pattern }];
        }

        if (category && String(category).trim()) filter.category = String(category).trim();
        if (location && String(location).trim()) filter.location = String(location).trim();
        if (type && ['Lost', 'Found'].includes(String(type))) filter.type = String(type);
        if (status && ['Active', 'Claimed', 'Returned'].includes(String(status))) {
            filter.status = String(status);
        }

        const sortSpec = SORT_OPTIONS[String(sort)] || SORT_OPTIONS.newest;

        // Clamp the paging values so a client cannot request 1,00,000 rows.
        const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
        const perPage = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 12));

        const [items, total] = await Promise.all([
            Item.find(filter)
                .sort(sortSpec)
                .skip((pageNumber - 1) * perPage)
                .limit(perPage)
                .lean(),
            Item.countDocuments(filter)
        ]);

        res.json({
            success: true,
            count: items.length,
            total,
            page: pageNumber,
            pages: Math.max(1, Math.ceil(total / perPage)),
            data: { items }
        });
    })
);

/**
 * GET /api/items/meta
 * The dropdown values, so the front end never hard-codes a second copy.
 */
router.get(
    '/meta',
    asyncHandler(async (req, res) => {
        res.json({
            success: true,
            data: {
                categories: CATEGORIES,
                locations: LOCATIONS,
                types: ['Lost', 'Found'],
                statuses: ['Active', 'Claimed', 'Returned'],
                sortOptions: Object.keys(SORT_OPTIONS)
            }
        });
    })
);

/**
 * GET /api/items/mine
 * Every listing created by the logged-in student (protected).
 */
router.get(
    '/mine',
    requireStudent,
    asyncHandler(async (req, res) => {
        const items = await Item.find({ studentId: req.session.studentId })
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, count: items.length, data: { items } });
    })
);

/**
 * GET /api/items/mine/stats
 * Counts used by the dashboard charts (extra feature).
 */
router.get(
    '/mine/stats',
    requireStudent,
    asyncHandler(async (req, res) => {
        const studentId = new mongoose.Types.ObjectId(req.session.studentId);

        const [byCategory, byStatus, byType, recent] = await Promise.all([
            Item.aggregate([
                { $match: { studentId } },
                { $group: { _id: '$category', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ]),
            Item.aggregate([
                { $match: { studentId } },
                { $group: { _id: '$status', count: { $sum: 1 } } }
            ]),
            Item.aggregate([
                { $match: { studentId } },
                { $group: { _id: '$type', count: { $sum: 1 } } }
            ]),
            // Reports filed over the last 6 months, for the trend line.
            Item.aggregate([
                { $match: { studentId } },
                {
                    $group: {
                        _id: {
                            year: { $year: '$createdAt' },
                            month: { $month: '$createdAt' }
                        },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { '_id.year': 1, '_id.month': 1 } }
            ])
        ]);

        res.json({
            success: true,
            data: {
                byCategory: byCategory.map((row) => ({ label: row._id, count: row.count })),
                byStatus: byStatus.map((row) => ({ label: row._id, count: row.count })),
                byType: byType.map((row) => ({ label: row._id, count: row.count })),
                monthly: recent.map((row) => ({
                    label: `${row._id.month}/${row._id.year}`,
                    count: row.count
                }))
            }
        });
    })
);

/**
 * GET /api/items/:id
 * Public single-listing lookup. Increments nothing, so it is cache friendly.
 */
router.get(
    '/:id',
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findById(req.params.id).lean();
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        res.json({ success: true, data: { item } });
    })
);

/**
 * POST /api/items
 * Create a Lost or Found report. Protected; the image is optional.
 */
router.post(
    '/',
    requireStudent,
    upload.single('image'),
    asyncHandler(async (req, res) => {
        rejectObjects(req.body);

        validate(ITEM_RULES, req.body);

        const imageUrl = req.file
            ? `/uploads/${req.file.filename}`
            : (req.body.imageUrl || '').trim();

        const item = await Item.create({
            type: req.body.type,
            itemName: String(req.body.itemName).trim(),
            description: String(req.body.description).trim(),
            category: req.body.category,
            location: String(req.body.location).trim(),
            date: new Date(req.body.date),
            imageUrl,
            studentName: String(req.body.studentName || req.session.studentName || '').trim(),
            contactEmail: String(req.body.contactEmail).trim().toLowerCase(),
            studentId: req.session.studentId,
            status: 'Active'
        });

        // Duplicate-item alert: is someone already reporting something very
        // similar? Shown to the student as a warning, never a hard block.
        const similar = await Item.find({
            _id: { $ne: item._id },
            status: 'Active',
            category: item.category,
            itemName: new RegExp(escapeRegex(item.itemName.split(' ')[0] || item.itemName), 'i')
        })
            .select('itemName type location date status')
            .limit(3)
            .lean();

        res.status(201).json({
            success: true,
            message: 'Item reported successfully',
            data: { item, possibleDuplicates: similar }
        });
    })
);

/**
 * PUT /api/items/:id
 * Update a listing. Only the student who filed it, or an admin, may do this.
 */
router.put(
    '/:id',
    requireUser,
    upload.single('image'),
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findById(req.params.id);
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        if (!canManage(item, req)) {
            throw new ApiError(403, 'You can only edit your own reports');
        }

        rejectObjects(req.body);
        validate(ITEM_RULES, req.body);

        if (req.file) {
            removeUpload(item.imageUrl);
            item.imageUrl = `/uploads/${req.file.filename}`;
        } else if (typeof req.body.imageUrl === 'string' && req.body.imageUrl !== item.imageUrl) {
            item.imageUrl = req.body.imageUrl.trim();
        }

        item.type = req.body.type;
        item.itemName = String(req.body.itemName).trim();
        item.description = String(req.body.description).trim();
        item.category = req.body.category;
        item.location = String(req.body.location).trim();
        item.date = new Date(req.body.date);
        item.contactEmail = String(req.body.contactEmail).trim().toLowerCase();
        if (req.body.studentName) {
            item.studentName = String(req.body.studentName).trim();
        }

        await item.save();

        res.json({ success: true, message: 'Item updated successfully', data: { item } });
    })
);

/**
 * PATCH /api/items/:id/status
 * Move a listing between Active, Claimed and Returned.
 */
router.patch(
    '/:id/status',
    requireUser,
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const { status } = req.body || {};
        validate(
            [
                {
                    field: 'status',
                    label: 'Status',
                    required: true,
                    type: 'enum',
                    allowed: ['Active', 'Claimed', 'Returned']
                }
            ],
            req.body
        );

        const item = await Item.findById(req.params.id);
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        if (!canManage(item, req)) {
            throw new ApiError(403, 'You can only change the status of your own reports');
        }

        item.status = status;
        await item.save();

        res.json({ success: true, message: `Item marked as ${status}`, data: { item } });
    })
);

/**
 * DELETE /api/items/:id
 * Owner or admin. Related claims are removed with the listing.
 */
router.delete(
    '/:id',
    requireUser,
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findById(req.params.id);
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        if (!canManage(item, req)) {
            throw new ApiError(403, 'You can only delete your own reports');
        }

        removeUpload(item.imageUrl);
        await Claim.deleteMany({ itemId: item._id });
        await item.deleteOne();

        res.json({ success: true, message: 'Item deleted successfully' });
    })
);

module.exports = router;
