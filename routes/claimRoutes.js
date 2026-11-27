// Claim management routes: submit, review, approve, reject, withdraw.
// Mounted at /api/claims

const express = require('express');
const mongoose = require('mongoose');

const Claim = require('../models/claim');
const Item = require('../models/item');
const User = require('../models/user');
const { requireStudent, requireUser } = require('../middleware/auth');
const { validate, rejectObjects } = require('../utils/validators');
const { ApiError, asyncHandler } = require('../middleware/error');

const router = express.Router();

const ITEM_FIELDS = 'itemName type category location date status imageUrl studentName';
const CLAIMANT_FIELDS = 'studentName email department';

/**
 * POST /api/claims
 * A student claims a Found (or Lost) listing that belongs to someone else.
 */
router.post(
    '/',
    requireStudent,
    asyncHandler(async (req, res) => {
        const { itemId, message, proofDetails } = req.body || {};
        rejectObjects(req.body);

        validate(
            [
                { field: 'itemId', label: 'Item id', required: true },
                { field: 'message', label: 'Claim message', required: true, min: 15, max: 700 },
                { field: 'proofDetails', label: 'Proof details', max: 400 }
            ],
            req.body
        );

        if (!mongoose.Types.ObjectId.isValid(itemId)) {
            throw new ApiError(400, 'Invalid item id');
        }

        const item = await Item.findById(itemId);
        if (!item) {
            throw new ApiError(404, 'Item not found');
        }

        // A student cannot claim the item they reported themselves.
        if (item.studentId && item.studentId.toString() === String(req.session.studentId)) {
            throw new ApiError(400, 'You cannot submit a claim for your own report');
        }

        if (item.status !== 'Active') {
            throw new ApiError(400, `This item is already marked as ${item.status}`);
        }

        const existingClaim = await Claim.findOne({
            itemId: item._id,
            claimantId: req.session.studentId,
            status: { $in: ['Pending', 'Approved'] }
        });

        if (existingClaim) {
            throw new ApiError(409, 'You have already submitted a claim for this item');
        }

        const claimant = await User.findById(req.session.studentId);
        if (!claimant) {
            throw new ApiError(401, 'Session expired. Please log in again.');
        }

        const claim = await Claim.create({
            itemId: item._id,
            claimantId: claimant._id,
            claimantName: claimant.studentName,
            claimantEmail: claimant.email,
            message: String(message).trim(),
            proofDetails: proofDetails ? String(proofDetails).trim() : '',
            status: 'Pending'
        });

        // Keep the counter on the item in step with the claims collection.
        await Item.updateOne({ _id: item._id }, { $inc: { claimCount: 1 } });

        res.status(201).json({
            success: true,
            message: 'Claim submitted. The finder will review it shortly.',
            data: { claim }
        });
    })
);

/**
 * GET /api/claims/mine
 * Claims this student has submitted, with the item details attached.
 */
router.get(
    '/mine',
    requireStudent,
    asyncHandler(async (req, res) => {
        const claims = await Claim.find({ claimantId: req.session.studentId })
            .populate('itemId', ITEM_FIELDS)
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, count: claims.length, data: { claims } });
    })
);

/**
 * GET /api/claims/received
 * Claims submitted against items this student reported - the review queue.
 */
router.get(
    '/received',
    requireStudent,
    asyncHandler(async (req, res) => {
        const myItems = await Item.find({ studentId: req.session.studentId }).select('_id').lean();
        const ids = myItems.map((row) => row._id);

        const claims = await Claim.find({ itemId: { $in: ids } })
            .populate('itemId', ITEM_FIELDS)
            .populate('claimantId', CLAIMANT_FIELDS)
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, count: claims.length, data: { claims } });
    })
);

/**
 * PATCH /api/claims/:id
 * Approve or reject a claim. Allowed for the owner of the item, or an admin.
 */
router.patch(
    '/:id',
    requireUser,
    asyncHandler(async (req, res) => {
        const { status, reviewNote } = req.body || {};
        rejectObjects(req.body);

        validate(
            [
                {
                    field: 'status',
                    label: 'Status',
                    required: true,
                    type: 'enum',
                    allowed: ['Approved', 'Rejected']
                },
                { field: 'reviewNote', label: 'Review note', max: 300 }
            ],
            req.body
        );

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid claim id');
        }

        const claim = await Claim.findById(req.params.id).populate('itemId');
        if (!claim) {
            throw new ApiError(404, 'Claim not found');
        }

        const item = claim.itemId;
        if (!item) {
            throw new ApiError(404, 'The item for this claim no longer exists');
        }

        const isItemOwner = item.studentId && item.studentId.toString() === String(req.session.studentId);
        const isAdmin = Boolean(req.session.isAdmin);

        if (!isItemOwner && !isAdmin) {
            throw new ApiError(403, 'Only the finder of the item or an admin can review this claim');
        }

        if (claim.status !== 'Pending') {
            throw new ApiError(400, `This claim has already been ${claim.status.toLowerCase()}`);
        }

        claim.status = status;
        claim.reviewNote = reviewNote ? String(reviewNote).trim() : '';
        claim.reviewedAt = new Date();
        await claim.save();

        if (status === 'Approved') {
            // The item is now spoken for.
            item.status = 'Claimed';
            await item.save();

            // Close the other open claims so nobody is left waiting.
            await Claim.updateMany(
                {
                    _id: { $ne: claim._id },
                    itemId: item._id,
                    status: 'Pending'
                },
                {
                    $set: {
                        status: 'Rejected',
                        reviewNote: 'Another claim for this item was approved.',
                        reviewedAt: new Date()
                    }
                }
            );
        }

        res.json({
            success: true,
            message: `Claim ${status.toLowerCase()} successfully`,
            data: { claim }
        });
    })
);

/**
 * DELETE /api/claims/:id
 * A claimant withdraws their own pending claim.
 */
router.delete(
    '/:id',
    requireUser,
    asyncHandler(async (req, res) => {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            throw new ApiError(400, 'Invalid claim id');
        }

        const claim = await Claim.findById(req.params.id);
        if (!claim) {
            throw new ApiError(404, 'Claim not found');
        }

        const isClaimant = claim.claimantId.toString() === String(req.session.studentId);
        const isAdmin = Boolean(req.session.isAdmin);

        if (!isClaimant && !isAdmin) {
            throw new ApiError(403, 'You can only withdraw your own claim');
        }

        if (claim.status !== 'Pending') {
            throw new ApiError(400, 'Only a pending claim can be withdrawn');
        }

        // Kept as a Withdrawn record rather than deleted, so the history stays
        // honest and the partial unique index lets the student claim again.
        claim.status = 'Withdrawn';
        claim.reviewedAt = new Date();
        await claim.save();

        await Item.updateOne(
            { _id: claim.itemId, claimCount: { $gt: 0 } },
            { $inc: { claimCount: -1 } }
        );

        res.json({ success: true, message: 'Claim withdrawn', data: { claim } });
    })
);

module.exports = router;
