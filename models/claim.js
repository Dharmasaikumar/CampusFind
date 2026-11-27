
const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema(
    {
        itemId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Item',
            required: true
        },
        claimantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        claimantName: {
            type: String,
            required: true,
            trim: true
        },
        claimantEmail: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        message: {
            type: String,
            required: true,
            trim: true,
            minlength: [15, 'Please describe the item in at least 15 characters'],
            maxlength: [700, 'Claim message must be at most 700 characters']
        },
        // Extra detail that helps the finder confirm the real owner.
        proofDetails: {
            type: String,
            trim: true,
            maxlength: [400, 'Proof details must be at most 400 characters'],
            default: ''
        },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected', 'Withdrawn'],
            default: 'Pending'
        },
        reviewNote: {
            type: String,
            trim: true,
            maxlength: 300,
            default: ''
        },
        reviewedAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

// A student may hold only one *open* claim per item, so a rejected or
// withdrawn claim can be submitted again later.
claimSchema.index(
    { itemId: 1, claimantId: 1 },
    {
        unique: true,
        partialFilterExpression: { status: { $in: ['Pending', 'Approved'] } }
    }
);

module.exports = mongoose.model('Claim', claimSchema);
