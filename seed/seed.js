/**
 * Seed script - inserts demo students, 12 sample item records and a few claims.
 *
 *   npm run seed
 *
 * It clears the Item, Claim and User collections first, so only run it against
 * your own development database.
 */

require('dotenv').config();

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const connectDB = require('../config/db');
const User = require('../models/user');
const Item = require('../models/item');
const Claim = require('../models/claim');

// Dates are given relative to today so the listings always look recent.
function daysAgo(days) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(10, 30, 0, 0);
    return date;
}

const STUDENTS = [
    {
        studentName: 'Dharma Sai Kumar',
        email: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
        department: 'B.Tech Computer Science',
        password: 'Campus@2026'
    },
    {
        studentName: 'Ananya Rao',
        email: 'ananya.rao@scds.saiuniversity.edu.in',
        department: 'B.Tech Computer Science',
        password: 'Campus@2026'
    },
    {
        studentName: 'Rahul Menon',
        email: 'rahul.menon@scds.saiuniversity.edu.in',
        department: 'B.Sc Data Science',
        password: 'Campus@2026'
    }
];

// 12 sample records, spread across categories, locations, types and statuses.
const ITEMS = [
    {
        type: 'Found',
        itemName: 'Black Dell Laptop Bag',
        description:
            'Black Dell backpack with a broken left zip and a blue keychain on the handle. Found on a chair near the reference section.',
        category: 'Bags & Backpacks',
        location: 'Main Library',
        date: daysAgo(1),
        studentName: 'Ananya Rao',
        contactEmail: 'ananya.rao@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Lost',
        itemName: 'iPhone 13 with Blue Cover',
        description:
            'Lost my iPhone 13 somewhere between the canteen and Block B. Blue silicone cover, screen has a small crack at the top right corner.',
        category: 'Mobile Phones',
        location: 'Central Canteen',
        date: daysAgo(2),
        studentName: 'Dharma Sai Kumar',
        contactEmail: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Found',
        itemName: 'Student ID Card - Roll 22CS1043',
        description:
            'Found a student ID card near the water cooler on the second floor. Name is partially visible, handing it to the administrative office.',
        category: 'ID Cards & Documents',
        location: 'Academic Block A',
        date: daysAgo(3),
        studentName: 'Rahul Menon',
        contactEmail: 'rahul.menon@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Lost',
        itemName: 'Silver Casio Wrist Watch',
        description:
            'Lost a silver Casio analog watch with a metal strap during the sports period. The strap has one link missing.',
        category: 'Clothing & Accessories',
        location: 'Sports Complex',
        date: daysAgo(4),
        studentName: 'Ananya Rao',
        contactEmail: 'ananya.rao@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Found',
        itemName: 'Brown Leather Wallet',
        description:
            'Brown leather wallet found under a table in the canteen. Contains a library card and some cash. Please describe the card to claim it.',
        category: 'Wallets & Purses',
        location: 'Central Canteen',
        date: daysAgo(5),
        studentName: 'Dharma Sai Kumar',
        contactEmail: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
        status: 'Claimed'
    },
    {
        type: 'Found',
        itemName: 'Bunch of Keys with Red Tag',
        description:
            'Three keys on a steel ring with a red plastic tag. Found on the steps of the hostel entrance.',
        category: 'Keys',
        location: 'Boys Hostel',
        date: daysAgo(6),
        studentName: 'Rahul Menon',
        contactEmail: 'rahul.menon@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Lost',
        itemName: 'Engineering Mathematics Textbook',
        description:
            'Lost my Engineering Mathematics textbook (B.S. Grewal). My name is written on the inside cover in blue ink.',
        category: 'Books & Stationery',
        location: 'Academic Block B',
        date: daysAgo(7),
        studentName: 'Dharma Sai Kumar',
        contactEmail: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Found',
        itemName: 'White Wired Earphones',
        description:
            'White wired earphones with a tangled cable, found in the computer lab near workstation 14. One earbud cover is missing.',
        category: 'Electronics',
        location: 'Computer Science Lab',
        date: daysAgo(8),
        studentName: 'Ananya Rao',
        contactEmail: 'ananya.rao@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Lost',
        itemName: 'Blue Nike Water Bottle',
        description:
            'Lost a blue Nike water bottle with a steel cap in the auditorium after the guest lecture. There is a sticker of a football on it.',
        category: 'Sports Equipment',
        location: 'Auditorium',
        date: daysAgo(9),
        studentName: 'Rahul Menon',
        contactEmail: 'rahul.menon@scds.saiuniversity.edu.in',
        status: 'Returned'
    },
    {
        type: 'Found',
        itemName: 'HP Laptop Charger',
        description:
            'HP laptop charger with a 65W brick found in the parking area. The cable has black insulation tape near the plug.',
        category: 'Laptops & Tablets',
        location: 'Parking Area',
        date: daysAgo(11),
        studentName: 'Dharma Sai Kumar',
        contactEmail: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Found',
        itemName: 'Gold Colour Earring',
        description:
            'Single gold colour earring found near the bus stop. Kept safely with the hostel warden. Please describe the design to claim.',
        category: 'Jewellery',
        location: 'Bus Stop',
        date: daysAgo(13),
        studentName: 'Ananya Rao',
        contactEmail: 'ananya.rao@scds.saiuniversity.edu.in',
        status: 'Active'
    },
    {
        type: 'Lost',
        itemName: 'Grey Hoodie with University Logo',
        description:
            'Lost a grey hoodie with the university logo on the chest, size M. Left it in the library reading room on Tuesday evening.',
        category: 'Clothing & Accessories',
        location: 'Main Library',
        date: daysAgo(15),
        studentName: 'Rahul Menon',
        contactEmail: 'rahul.menon@scds.saiuniversity.edu.in',
        status: 'Active'
    }
];

async function seed() {
    try {
        await connectDB();

        console.log('[seed] clearing existing data...');
        await Promise.all([
            Item.deleteMany({}),
            Claim.deleteMany({}),
            User.deleteMany({})
        ]);

        console.log('[seed] creating students...');
        const createdUsers = [];

        for (const student of STUDENTS) {
            const passwordHash = await bcrypt.hash(student.password, 10);
            const user = await User.create({
                studentName: student.studentName,
                email: student.email,
                department: student.department,
                passwordHash
            });
            createdUsers.push(user);
        }

        // Look users up by email so each item is owned by the right student.
        const byEmail = new Map(createdUsers.map((user) => [user.email, user]));

        console.log('[seed] creating item records...');
        const createdItems = [];

        for (const item of ITEMS) {
            const owner = byEmail.get(item.contactEmail);
            const created = await Item.create({
                ...item,
                studentId: owner ? owner._id : undefined
            });
            createdItems.push(created);
        }

        // A few claims so the dashboards and the admin queue are not empty.
        console.log('[seed] creating sample claims...');
        const wallet = createdItems.find((item) => item.itemName === 'Brown Leather Wallet');
        const bag = createdItems.find((item) => item.itemName === 'Black Dell Laptop Bag');
        const keys = createdItems.find((item) => item.itemName.includes('Bunch of Keys'));

        const claims = [
            {
                itemId: wallet._id,
                claimantId: byEmail.get('rahul.menon@scds.saiuniversity.edu.in')._id,
                claimantName: 'Rahul Menon',
                claimantEmail: 'rahul.menon@scds.saiuniversity.edu.in',
                message:
                    'That is my wallet. The library card inside is issued to me and the cash was about 250 rupees.',
                proofDetails: 'Library card number ends with 7712.',
                status: 'Approved'
            },
            {
                itemId: bag._id,
                claimantId: byEmail.get('dharmasaikumar.p-29@scds.saiuniversity.edu.in')._id,
                claimantName: 'Dharma Sai Kumar',
                claimantEmail: 'dharmasaikumar.p-29@scds.saiuniversity.edu.in',
                message:
                    'I think this is my bag. Mine has a blue keychain on the handle and the left zip is broken.',
                proofDetails: 'There was a green notebook inside with my name.',
                status: 'Pending'
            },
            {
                itemId: keys._id,
                claimantId: byEmail.get('ananya.rao@scds.saiuniversity.edu.in')._id,
                claimantName: 'Ananya Rao',
                claimantEmail: 'ananya.rao@scds.saiuniversity.edu.in',
                message:
                    'Those keys may be mine. I lost a set with a red tag outside the hostel on the same day.',
                proofDetails: 'One key is for a steel almirah.',
                status: 'Pending'
            }
        ];

        for (const claim of claims) {
            await Claim.create(claim);
            await Item.updateOne({ _id: claim.itemId }, { $inc: { claimCount: 1 } });
        }

        console.log('\n[seed] done');
        console.log(`  students : ${createdUsers.length}`);
        console.log(`  items    : ${createdItems.length}`);
        console.log(`  claims   : ${claims.length}`);
        console.log('\n  Login with any of these accounts:');
        STUDENTS.forEach((student) => {
            console.log(`    ${student.email}  /  ${student.password}`);
        });
        console.log('\n  Admin login uses ADMIN_PASSWORD from your .env file.');

        await mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('[seed] failed:', error.message);
        process.exit(1);
    }
}

seed();
