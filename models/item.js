
const mongoose = require('mongoose');

// Category list required by the project brief (item reporting + category filter).
const CATEGORIES = [
    'Electronics',
    'Mobile Phones',
    'Laptops & Tablets',
    'ID Cards & Documents',
    'Books & Stationery',
    'Bags & Backpacks',
    'Wallets & Purses',
    'Keys',
    'Clothing & Accessories',
    'Sports Equipment',
    'Jewellery',
    'Other'
];

// Campus locations used by the reporting form and the location filter.
const LOCATIONS = [
    'Main Library',
    'Academic Block A',
    'Academic Block B',
    'Computer Science Lab',
    'Central Canteen',
    'Boys Hostel',
    'Girls Hostel',
    'Sports Complex',
    'Auditorium',
    'Administrative Office',
    'Parking Area',
    'Bus Stop',
    'Other'
];

const itemSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ['Lost', 'Found'],
            required: true
        },
        itemName: {
            type: String,
            required: true,
            trim: true,
            minlength: [3, 'Item name must be at least 3 characters'],
            maxlength: [100, 'Item name must be at most 100 characters']
        },
        description: {
            type: String,
            required: true,
            trim: true,
            minlength: [10, 'Description must be at least 10 characters'],
            maxlength: [1000, 'Description must be at most 1000 characters']
        },
        // Added for the brief: items are grouped so they can be filtered.
        category: {
            type: String,
            enum: {
                values: CATEGORIES,
                message: 'Invalid category'
            },
            required: true
        },
        location: {
            type: String,
            required: true,
            trim: true
        },
        date: {
            type: Date,
            required: true
        },
        // Optional photo of the item. Either an uploaded file path
        // (/uploads/xxxx.jpg) or an external image URL.
        imageUrl: {
            type: String,
            default: '',
            trim: true
        },
        studentName: {
            type: String,
            required: true,
            trim: true
        },
        contactEmail: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },
        studentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        status: {
            type: String,
            enum: ['Active', 'Claimed', 'Returned'],
            default: 'Active'
        },
        // Kept in sync by the claim routes so the dashboard can show how many
        // people are asking for an item without an extra aggregation.
        claimCount: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    { timestamps: true }
);

// Keyword search runs over the item name and the description.
itemSchema.index({ itemName: 'text', description: 'text' });
// Covers the filter + sort combinations used by GET /api/items.
itemSchema.index({ type: 1, category: 1, status: 1, date: -1 });
itemSchema.index({ location: 1, date: -1 });

const Item = mongoose.model('Item', itemSchema);

module.exports = Item;
module.exports.CATEGORIES = CATEGORIES;
module.exports.LOCATIONS = LOCATIONS;
