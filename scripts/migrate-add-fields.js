/**
 * Migration for databases created by the earlier version of the project.
 *
 *   npm run migrate:dry     (report only, changes nothing)
 *   npm run migrate         (apply the changes)
 *
 * The first version of the Item model had no category, no imageUrl and no
 * claimCount, and the Claim model had no proofDetails, reviewNote or
 * reviewedAt. Category is now a required field, so records written before that
 * change would render as "undefined" in the interface and would not appear in
 * any category filter.
 *
 * This script fills in the missing fields on existing documents instead of
 * deleting them, so any real data already in the database is preserved.
 */

require('dotenv').config();

const mongoose = require('mongoose');

const connectDB = require('../config/db');
const Item = require('../models/item');
const Claim = require('../models/claim');
const User = require('../models/user');

const DRY_RUN = process.argv.includes('--dry-run') || process.argv.includes('-n');

function log(...args) {
    console.log(DRY_RUN ? '[dry-run]' : '[migrate]', ...args);
}

async function migrateItems() {
    // A field that is missing or null is matched with $in: [null].
    const withoutCategory = await Item.find({
        $or: [{ category: { $exists: false } }, { category: null }, { category: '' }]
    });

    log(`items missing a category: ${withoutCategory.length}`);

    for (const item of withoutCategory) {
        // Keep the record usable rather than guessing a wrong category.
        if (!DRY_RUN) {
            item.category = 'Other';
        }
        log(`  "${item.itemName}" -> category "Other"`);
    }

    const withoutImage = await Item.find({
        $or: [{ imageUrl: { $exists: false } }, { imageUrl: null }]
    });

    log(`items missing imageUrl: ${withoutImage.length}`);
    if (!DRY_RUN) {
        await Item.updateMany(
            { $or: [{ imageUrl: { $exists: false } }, { imageUrl: null }] },
            { $set: { imageUrl: '' } }
        );
    }

    // claimCount is derived, so rebuild it from the claims collection rather
    // than setting it to zero and losing the real number.
    const withoutCount = await Item.find({
        $or: [{ claimCount: { $exists: false } }, { claimCount: null }]
    });

    log(`items missing claimCount: ${withoutCount.length}`);

    for (const item of withoutCount) {
        const actual = await Claim.countDocuments({
            itemId: item._id,
            status: { $in: ['Pending', 'Approved'] }
        });

        if (!DRY_RUN) {
            item.claimCount = actual;
        }
        log(`  "${item.itemName}" -> claimCount ${actual}`);
    }

    if (!DRY_RUN) {
        for (const item of [...withoutCategory, ...withoutCount]) {
            await item.save();
        }
    }

    return withoutCategory.length + withoutImage.length + withoutCount.length;
}

async function migrateClaims() {
    const result = await Claim.updateMany(
        { $or: [{ proofDetails: { $exists: false } }, { proofDetails: null }] },
        { $set: { proofDetails: '' } }
    );

    log(`claims missing proofDetails: ${result.matchedCount || 0}`);

    const noteResult = await Claim.updateMany(
        { $or: [{ reviewNote: { $exists: false } }, { reviewNote: null }] },
        { $set: { reviewNote: '' } }
    );

    log(`claims missing reviewNote: ${noteResult.matchedCount || 0}`);

    const reviewed = await Claim.updateMany(
        { status: { $in: ['Approved', 'Rejected'] }, reviewedAt: null },
        [{ $set: { reviewedAt: '$updatedAt' } }]
    );

    log(`reviewed claims without a reviewedAt timestamp: ${reviewed.matchedCount || 0}`);

    return (result.matchedCount || 0) + (noteResult.matchedCount || 0);
}

async function migrateUsers() {
    const result = await User.updateMany(
        { $or: [{ department: { $exists: false } }, { department: null }] },
        { $set: { department: '' } }
    );

    log(`students missing the department field: ${result.matchedCount || 0}`);
    return result.matchedCount || 0;
}

async function run() {
    try {
        await connectDB();

        const [items, claims, users] = await Promise.all([
            Item.countDocuments(),
            Claim.countDocuments(),
            User.countDocuments()
        ]);

        log(`database contains ${items} items, ${claims} claims, ${users} students`);

        const itemChanges = await migrateItems();
        const claimChanges = await migrateClaims();
        const userChanges = await migrateUsers();

        log('---');
        log(`documents updated: ${itemChanges + claimChanges + userChanges}`);

        if (DRY_RUN) {
            log('nothing was written; re-run without --dry-run to apply');
        } else {
            log('migration complete');
        }

        await mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('[migrate] failed:', error.message);
        process.exit(1);
    }
}

run();
