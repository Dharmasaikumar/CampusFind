// Student authentication routes: register, login, logout, current user.
// Mounted at /api/auth

const express = require('express');
const bcrypt = require('bcryptjs');

const User = require('../models/user');
const { validate, rejectObjects } = require('../utils/validators');
const { ApiError, asyncHandler } = require('../middleware/error');
const { rateLimit } = require('../middleware/rateLimit');
const { requireStudent } = require('../middleware/auth');

const router = express.Router();

// Slows down password guessing on the credential endpoints.
const credentialLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: 'Too many login attempts. Please wait 15 minutes and try again.'
});

// POST /api/auth/register
router.post(
    '/register',
    credentialLimiter,
    asyncHandler(async (req, res) => {
        const { studentName, email, password, department } = req.body || {};
        rejectObjects(req.body);

        validate(
            [
                {
                    field: 'studentName',
                    label: 'Name',
                    required: true,
                    min: 3,
                    max: 60
                },
                { field: 'email', label: 'Email', required: true, type: 'email' },
                {
                    field: 'password',
                    label: 'Password',
                    required: true,
                    min: 8,
                    max: 72
                },
                { field: 'department', label: 'Department', max: 80 }
            ],
            req.body
        );

        const normalisedEmail = String(email).trim().toLowerCase();

        const existing = await User.findOne({ email: normalisedEmail });
        if (existing) {
            throw new ApiError(409, 'An account with this email already exists');
        }

        // bcrypt with 10 salt rounds: slow enough to resist brute force.
        const passwordHash = await bcrypt.hash(String(password), 10);

        const user = await User.create({
            studentName: String(studentName).trim(),
            email: normalisedEmail,
            passwordHash,
            department: department ? String(department).trim() : ''
        });

        // Log the student straight in after registering.
        req.session.studentId = user._id.toString();
        req.session.studentName = user.studentName;

        res.status(201).json({
            success: true,
            message: 'Registration successful',
            data: { user: user.toSafeJSON() }
        });
    })
);

// POST /api/auth/login
router.post(
    '/login',
    credentialLimiter,
    asyncHandler(async (req, res) => {
        const { email, password } = req.body || {};
        rejectObjects(req.body);

        validate(
            [
                { field: 'email', label: 'Email', required: true, type: 'email' },
                { field: 'password', label: 'Password', required: true, min: 1 }
            ],
            req.body
        );

        // passwordHash is select:false on the schema, so ask for it explicitly.
        const user = await User.findOne({
            email: String(email).trim().toLowerCase()
        }).select('+passwordHash');

        // The same message is returned for "no such account" and "wrong
        // password", so the endpoint cannot be used to discover registered emails.
        const passwordMatches = user
            ? await bcrypt.compare(String(password), user.passwordHash)
            : false;

        if (!user || !passwordMatches) {
            throw new ApiError(401, 'Invalid email or password');
        }

        req.session.studentId = user._id.toString();
        req.session.studentName = user.studentName;

        res.json({
            success: true,
            message: 'Login successful',
            data: { user: user.toSafeJSON() }
        });
    })
);

// POST /api/auth/logout
router.post(
    '/logout',
    asyncHandler(async (req, res) => {
        if (!req.session) {
            return res.json({ success: true, message: 'Already logged out' });
        }

        // Destroy the server-side session, then clear the cookie.
        return req.session.destroy((error) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: 'Logout failed. Please try again.'
                });
            }

            res.clearCookie('connect.sid');
            return res.json({ success: true, message: 'Logged out successfully' });
        });
    })
);

// GET /api/auth/me - lets the front end restore the session on page load.
router.get(
    '/me',
    requireStudent,
    asyncHandler(async (req, res) => {
        const user = await User.findById(req.session.studentId);

        if (!user) {
            // The session points at a deleted account; clean it up.
            req.session.destroy(() => {});
            throw new ApiError(401, 'Session expired. Please log in again.');
        }

        res.json({ success: true, data: { user: user.toSafeJSON() } });
    })
);

module.exports = router;
