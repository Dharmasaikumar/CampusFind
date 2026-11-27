
require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');

const connectDB = require('./config/db');
const { requireAdmin, attachStudent, verifyAdminPassword } = require('./middleware/auth');
const { rateLimit } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');

const itemRoutes = require('./routes/itemRoutes');
const authRoutes = require('./routes/authRoutes');
const claimRoutes = require('./routes/claimRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

// The app runs behind a hosting proxy (Render / Railway / Nginx), so trust the
// first proxy hop. This makes req.ip and secure cookies behave correctly.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ---------- Core middleware ----------
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Small set of security headers (the equivalent of the essentials helmet adds).
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');
    next();
});

// ---------- Session configuration ----------
app.use(
    session({
        name: 'connect.sid',
        secret: process.env.SESSION_SECRET || 'development_only_secret',
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true, // JavaScript cannot read the cookie (blocks XSS theft)
            sameSite: 'lax', // blocks most cross-site request forgery
            secure: process.env.NODE_ENV === 'production', // HTTPS only in production
            maxAge: 60 * 60 * 1000 // one hour
        }
    })
);

// Makes req.studentId / req.isAdmin available to every view and route.
app.use(attachStudent);

// ---------- API routes ----------
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/admin', adminRoutes);

// ---------- Admin login ----------
const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Too many admin login attempts. Please try again later.'
});

app.post('/api/admin/login', adminLoginLimiter, async (req, res) => {
    const { password } = req.body || {};

    if (typeof password !== 'string' || password.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Admin password is required'
        });
    }

    const isValid = await verifyAdminPassword(password);

    if (!isValid) {
        return res.status(401).json({
            success: false,
            message: 'Incorrect admin password.'
        });
    }

    // A fresh session id on privilege change prevents session fixation.
    return req.session.regenerate((regenerateError) => {
        if (regenerateError) {
            return res.status(500).json({
                success: false,
                message: 'Login failed. Please try again.'
            });
        }

        req.session.isAdmin = true;

        return res.status(200).json({
            success: true,
            message: 'Admin login successful!'
        });
    });
});

// Is an admin currently signed in?
app.get('/api/admin/session', (req, res) => {
    res.json({
        loggedIn: Boolean(req.session && req.session.isAdmin)
    });
});

// Admin logout
app.post('/api/admin/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: 'Logout failed.'
            });
        }

        res.clearCookie('connect.sid');

        return res.json({
            success: true,
            message: 'Logged out successfully.'
        });
    });
});

// Health check, useful for the hosting platform.
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'CampusFind API is running',
        time: new Date().toISOString()
    });
});

// Kept from the original build so the old test URL keeps working.
app.get('/test', (req, res) => {
    res.send('Server is working!');
});

// ---------- Pages ----------
// Protected admin dashboard page.
app.get('/admin-dashboard.html', requireAdmin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin-dashboard.html'));
});

// Student dashboard page (the page itself checks the API session).
app.get('/student-dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'student-dashboard.html'));
});

// ---------- Static files ----------
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));

// Home page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------- Errors ----------
app.use(notFound);
app.use(errorHandler);

// ---------- Startup ----------
async function startServer() {
    if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
        throw new Error('ADMIN_PASSWORD or ADMIN_PASSWORD_HASH must be set in .env');
    }

    if (!process.env.SESSION_SECRET) {
        throw new Error('SESSION_SECRET must be set in .env');
    }

    await connectDB();

    const PORT = process.env.PORT || 3001;

    return app.listen(PORT, () => {
        console.log('Campus Lost and Found Portal');
        console.log(`Server running at http://localhost:${PORT}`);
    });
}

// Only listen when this file is executed directly, so tests can require the
// app without opening a port.
if (require.main === module) {
    startServer().catch((error) => {
        console.error('Server startup failed:', error.message);
        process.exit(1);
    });
}

module.exports = { app, startServer };
