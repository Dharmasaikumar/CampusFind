// Minimal in-memory rate limiter.
// Written by hand instead of pulling another package: it shows how a limiter
// works and keeps the dependency list short. Keyed by IP address.

function rateLimit({ windowMs = 15 * 60 * 1000, max = 30, message } = {}) {
    const hits = new Map();

    return function limiter(req, res, next) {
        const key = req.ip || req.socket.remoteAddress || 'unknown';
        const now = Date.now();

        const entry = hits.get(key) || { count: 0, resetAt: now + windowMs };

        // Start a fresh window once the old one has expired.
        if (now > entry.resetAt) {
            entry.count = 0;
            entry.resetAt = now + windowMs;
        }

        entry.count += 1;
        hits.set(key, entry);

        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

        if (entry.count > max) {
            res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).json({
                success: false,
                message: message || 'Too many requests. Please try again later.'
            });
        }

        // Keep the map from growing without bound.
        if (hits.size > 5000) {
            for (const [ip, value] of hits) {
                if (now > value.resetAt) hits.delete(ip);
            }
        }

        return next();
    };
}

module.exports = { rateLimit };
