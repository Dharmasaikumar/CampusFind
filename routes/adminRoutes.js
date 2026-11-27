// Administrator routes: statistics, moderation of listings and claims.
// Mounted at /api/admin - every route is protected by requireAdmin.

const express = require('express');
const mongoose = require('mongoose');

const Item = require('../models/item');
const Claim = require('../models/claim');
const User = require('../models/user');
const { requireAdmin } = require('../middleware/auth');
const { upload, removeUpload } = require('../middleware/upload');
const { ApiError, asyncHandler } = require('../middleware/error');

const router = express.Router();

/**
 * GET /api/admin/stats
 * Powers the admin dashboard counters and charts (extra feature).
 */
router.get(
    '/stats',
    requireAdmin,
    asyncHandler(async (req, res) => {
        const [
            totalItems,
            activeItems,
            claimedItems,
            returnedItems,
            lostCount,
            foundCount,
            totalClaims,
            pendingClaims,
            totalStudents,
            byCategory,
            byLocation,
            byStatus,
            monthly,
            topClaimed
        ] = await Promise.all([
            Item.countDocuments(),
            Item.countDocuments({ status: 'Active' }),
            Item.countDocuments({ status: 'Claimed' }),
            Item.countDocuments({ status: 'Returned' }),
            Item.countDocuments({ type: 'Lost' }),
            Item.countDocuments({ type: 'Found' }),
            Claim.countDocuments(),
            Claim.countDocuments({ status: 'Pending' }),
            User.countDocuments(),
            Item.aggregate([
                { $group: { _id: '$category', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ]),
            Item.aggregate([
                { $group: { _id: '$location', count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 8 }
            ]),
            Item.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
            Item.aggregate([
                {
                    $group: {
                        _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { '_id.year': 1, '_id.month': 1 } },
                { $limit: 12 }
            ]),
            Item.find({ claimCount: { $gt: 0 } })
                .sort({ claimCount: -1 })
                .limit(5)
                .select('itemName claimCount status type category')
                .lean()
        ]);

        res.json({
            success: true,
            data: {
                totals: {
                    items: totalItems,
                    active: activeItems,
                    claimed: claimedItems,
                    returned: returnedItems,
                    lost: lostCount,
                    found: foundCount,
                    claims: totalClaims,
                    pendingClaims,
                    students: totalStudents
                },
                byCategory: byCategory.map((row) => ({ label: row._id, count: row.count })),
                byLocation: byLocation.map((row) => ({ label: row._id, count: row.count })),
                byStatus: byStatus.map((row) => ({ label: row._id, count: row.count })),
                monthly: monthly.map((row) => ({
                    label: `${row._id.month}/${row._id.year}`,
                    count: row.count
                })),
                topClaimed
            }
        });
    })
);

/**
 * GET /api/admin/items
 * Every listing, including claimed and returned ones, newest first.
 */
router.get(
    '/items',
    requireAdmin,
    asyncHandler(async (req, res) => {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));

        const filter = {};
        if (req.query.type) filter.type = String(req.query.type);
        if (req.query.status) filter.status = String(req.query.status);

        const [items, total] = await Promise.all([
            Item.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Item.countDocuments(filter)
        ]);

        res.json({
            success: true,
            count: items.length,
            total,
            page,
            pages: Math.max(1, Math.ceil(total / limit)),
            data: { items }
        });
    })
);

/**
 * PATCH /api/admin/items/:id/status
 * Force a listing into a status, for example closing a duplicate report.
 */
router.patch(
    '/items/:id/status',
    requireAdmin,
    asyncHandler(async (req, res) => {
        const { status } = req.body || {};

        if (!['Active', 'Claimed', 'Returned'].includes(status)) {
            throw new ApiError(400, 'Status must be Active, Claimed or Returned');
        }

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true, runValidators: true }
        );

        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        res.json({ success: true, message: `Item marked as ${status}`, data: { item } });
    })
);

/**
 * DELETE /api/admin/items/:id
 * Removes a listing and every claim attached to it.
 */
router.delete(
    '/items/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findById(req.params.id);
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        removeUpload(item.imageUrl);
        await Claim.deleteMany({ itemId: item._id });
        await item.deleteOne();

        res.json({ success: true, message: 'Report deleted successfully' });
    })
);

/**
 * GET /api/admin/claims
 * The moderation queue across the whole portal.
 */
router.get(
    '/claims',
    requireAdmin,
    asyncHandler(async (req, res) => {
        const filter = {};
        if (req.query.status) filter.status = String(req.query.status);

        const claims = await Claim.find(filter)
            .populate('itemId', 'itemName type category location status')
            .populate('claimantId', 'studentName email department')
            .sort({ createdAt: -1 })
            .limit(200)
            .lean();

        res.json({ success: true, count: claims.length, data: { claims } });
    })
);

/**
 * GET /api/admin/students
 * Registered students. Passwords are never included.
 */
router.get(
    '/students',
    requireAdmin,
    asyncHandler(async (req, res) => {
        const students = await User.find()
            .select('studentName email department createdAt')
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, count: students.length, data: { students } });
    })
);

module.exports = router;
