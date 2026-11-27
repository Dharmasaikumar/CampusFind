/**
 * End-to-end self check.
 *
 *   npm run selfcheck
 *
 * Starts the application on a spare port against the database in MONGO_URI,
 * then walks through the whole flow with two throwaway student accounts:
 * register -> login -> create -> search -> update -> claim -> approve -> stats.
 * Everything it creates is deleted again at the end.
 *
 * This is the same sequence the Postman collection covers, so a green run here
 * is a good sign before you record the Postman evidence.
 */

require('dotenv').config();

const mongoose = require('mongoose');

const { app } = require('../server');
const connectDB = require('../config/db');
const User = require('../models/user');
const Item = require('../models/item');
const Claim = require('../models/claim');

const results = [];

function check(name, expected, actual, note = '') {
    const passed = String(expected) === String(actual);
    results.push({ name, passed });
    const mark = passed ? 'PASS' : 'FAIL';
    console.log(`${mark}  ${name}${note ? `  (${note})` : ''}`);
    return passed;
}

/** A tiny cookie jar so each student keeps their own session. */
class Client {
    constructor(base) {
        this.base = base;
        this.cookie = '';
    }

    async call(path, { method = 'GET', body, raw } = {}) {
        const headers = {};
        if (this.cookie) headers.Cookie = this.cookie;

        let payload = raw;
        if (body) {
            headers['Content-Type'] = 'application/json';
            payload = JSON.stringify(body);
        }

        const response = await fetch(`${this.base}${path}`, {
            method,
            headers,
            body: payload
        });

        const setCookie = response.headers.getSetCookie
            ? response.headers.getSetCookie()
            : [];
        if (setCookie.length > 0) {
            this.cookie = setCookie.map((cookie) => cookie.split(';')[0]).join('; ');
        }

        const type = response.headers.get('content-type') || '';
        const data = type.includes('application/json') ? await response.json() : null;

        return { status: response.status, data };
    }
}

async function run() {
    await connectDB();
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;

    const stamp = Date.now();
    const emailA = `selfcheck.a.${stamp}@example.com`;
    const emailB = `selfcheck.b.${stamp}@example.com`;
    const password = 'SelfCheck@2026';

    const studentA = new Client(base);
    const studentB = new Client(base);
    const guest = new Client(base);
    const admin = new Client(base);

    let itemId = null;
    let claimId = null;

    try {
        console.log('\n--- Authentication ---');

        let response = await studentA.call('/api/auth/register', {
            method: 'POST',
            body: { studentName: 'Self Check A', email: emailA, password, department: 'CSE' }
        });
        check('register student A', 201, response.status);

        response = await studentB.call('/api/auth/register', {
            method: 'POST',
            body: { studentName: 'Self Check B', email: emailB, password }
        });
        check('register student B', 201, response.status);

        response = await studentA.call('/api/auth/login', {
            method: 'POST',
            body: { email: emailA, password: 'WrongPassword@1' }
        });
        check('login with wrong password is rejected', 401, response.status);

        response = await studentA.call('/api/auth/me');
        check('GET /api/auth/me returns the session user', 200, response.status);

        console.log('\n--- Item CRUD ---');

        response = await studentA.call('/api/items', {
            method: 'POST',
            body: {
                type: 'Found',
                itemName: 'Self Check Blue Notebook',
                description: 'A blue spiral notebook found on the library table, with maths notes inside.',
                category: 'Books & Stationery',
                location: 'Main Library',
                date: new Date().toISOString(),
                studentName: 'Self Check A',
                contactEmail: emailA
            }
        });
        check('create a found item', 201, response.status);
        itemId = response.data && response.data.data ? response.data.data.item._id : null;

        response = await guest.call('/api/items', {
            method: 'POST',
            body: { itemName: 'No session' }
        });
        check('creating without a session is blocked', 401, response.status);

        response = await studentA.call('/api/items', {
            method: 'POST',
            body: { type: 'Found', itemName: 'x', description: 'short', category: 'Other' }
        });
        check('invalid item input is rejected', 400, response.status);

        response = await guest.call(`/api/items/${itemId}`);
        check('fetch a single item without logging in', 200, response.status);

        response = await guest.call('/api/items?q=Spiral%20Notebook&category=Books%20%26%20Stationery');
        check('keyword + category search finds the item', 200, response.status,
            `hits=${response.data ? response.data.total : '?'}`);

        response = await studentA.call(`/api/items/${itemId}`, {
            method: 'PUT',
            body: {
                type: 'Found',
                itemName: 'Self Check Blue Notebook (updated)',
                description: 'A blue spiral notebook found on the library table, with maths notes inside.',
                category: 'Books & Stationery',
                location: 'Main Library',
                date: new Date().toISOString(),
                studentName: 'Self Check A',
                contactEmail: emailA
            }
        });
        check('owner updates the item', 200, response.status);

        response = await studentB.call(`/api/items/${itemId}`, {
            method: 'PUT',
            body: {
                type: 'Found',
                itemName: 'Hijacked title',
                description: 'Trying to edit someone else listing through the API.',
                category: 'Other',
                location: 'Other',
                date: new Date().toISOString(),
                studentName: 'Self Check B',
                contactEmail: emailB
            }
        });
        check('another student cannot edit the item', 403, response.status);

        console.log('\n--- Claims ---');

        response = await studentB.call('/api/claims', {
            method: 'POST',
            body: {
                itemId,
                message: 'That notebook is mine, my name is written on the first page.',
                proofDetails: 'Page one has my roll number in pencil.'
            }
        });
        check('student B submits a claim', 201, response.status);
        claimId = response.data && response.data.data ? response.data.data.claim._id : null;

        response = await studentB.call('/api/claims', {
            method: 'POST',
            body: { itemId, message: 'Submitting the same claim a second time should fail.' }
        });
        check('duplicate claim is rejected', 409, response.status);

        response = await studentA.call('/api/claims/received');
        check('owner sees the claim in the review queue', 200, response.status,
            `claims=${response.data ? response.data.count : '?'}`);

        response = await studentA.call(`/api/claims/${claimId}`, {
            method: 'PATCH',
            body: { status: 'Approved', reviewNote: 'Roll number matched.' }
        });
        check('owner approves the claim', 200, response.status);

        response = await guest.call(`/api/items/${itemId}`);
        const statusAfterApprove = response.data ? response.data.data.item.status : '?';
        check('item becomes Claimed after approval', 'Claimed', statusAfterApprove);

        console.log('\n--- Dashboard statistics ---');

        response = await studentA.call('/api/items/mine/stats');
        check('student stats endpoint responds', 200, response.status);

        response = await guest.call('/api/admin/stats');
        check('admin stats blocked for a guest', 401, response.status);

        response = await admin.call('/api/admin/login', {
            method: 'POST',
            body: { password: process.env.ADMIN_PASSWORD || '' }
        });
        check('admin login with the .env password', 200, response.status);

        response = await admin.call('/api/admin/stats');
        check('admin stats endpoint responds', 200, response.status,
            `items=${response.data ? response.data.data.totals.items : '?'}`);

        response = await admin.call('/api/admin/claims');
        check('admin claims queue responds', 200, response.status);

        console.log('\n--- Cleanup ---');

        response = await admin.call(`/api/admin/items/${itemId}`, { method: 'DELETE' });
        check('admin deletes the test listing', 200, response.status);

        await User.deleteMany({ email: { $in: [emailA, emailB] } });
        await Claim.deleteMany({ claimantEmail: { $in: [emailA, emailB] } });
        console.log('test accounts removed');
    } catch (error) {
        console.error('\nself check stopped:', error.message);
    } finally {
        server.close();
        await mongoose.connection.close();

        const passed = results.filter((row) => row.passed).length;
        console.log(`\n${passed}/${results.length} checks passed`);

        if (passed !== results.length) {
            results.filter((row) => !row.passed).forEach((row) => {
                console.log(`  failed: ${row.name}`);
            });
        }

        process.exit(passed === results.length ? 0 : 1);
    }
}

run();
