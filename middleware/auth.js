// Session-based access control.
// Students authenticate with email + password (bcrypt hash in MongoDB) and the
// result is stored in the express-session cookie. The administrator uses a
// separate password from the environment, because the admin account is a single
// portal operator rather than a registered student.

const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Runs before any protected student route.
function requireStudent(req, res, next) {
    if (req.session && req.session.studentId) {
        return next();
    }

    return res.status(401).json({
        success: false,
        message: 'Not authorised. Please log in to continue.'
    });
}

// Runs before a route that either a signed-in student OR a signed-in
// administrator may use: reviewing claims, and editing or deleting a listing.
// requireStudent would lock the administrator out, because an admin session
// carries isAdmin and not studentId.
function requireUser(req, res, next) {
    const isStudent = Boolean(req.session && req.session.studentId);
    const isAdmin = Boolean(req.session && req.session.isAdmin);

    if (isStudent || isAdmin) {
        return next();
    }

    return res.status(401).json({
        success: false,
        message: 'Not authorised. Please log in to continue.'
    });
}

// Runs before any protected admin route.
// API requests get a JSON 401 so the fetch() caller can react; page requests
// are redirected to the admin login screen.
function requireAdmin(req, res, next) {
    if (req.session && req.session.isAdmin) {
        return next();
    }

    if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({
            success: false,
            message: 'Not authorised. Administrator login required.'
        });
    }

    return res.redirect('/admin.html');
}

// Attaches the logged-in student id to the request when present, but never
// blocks. Used by public pages that show slightly different controls to a
// signed-in student (for example "Submit a claim").
function attachStudent(req, res, next) {
    req.studentId = (req.session && req.session.studentId) || null;
    req.isAdmin = Boolean(req.session && req.session.isAdmin);
    return next();
}

/**
 * Compares the submitted admin password with the configured secret.
 *
 * If ADMIN_PASSWORD_HASH is set (a bcrypt hash) it is used; otherwise the
 * plaintext ADMIN_PASSWORD from .env is compared in constant time so that the
 * comparison cannot be used as a timing oracle.
 */
async function verifyAdminPassword(candidate) {
    if (typeof candidate !== 'string' || candidate.length === 0) {
        return false;
    }

    const hash = process.env.ADMIN_PASSWORD_HASH;
    if (hash) {
        return bcrypt.compare(candidate, hash);
    }

    const expected = process.env.ADMIN_PASSWORD;
    if (!expected) return false;

    // Hash both sides to equal length, then compare with timingSafeEqual.
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(a, b);
}

module.exports = {
    requireStudent,
    requireUser,
    requireAdmin,
    attachStudent,
    verifyAdminPassword
};
