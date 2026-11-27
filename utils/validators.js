// Small dependency-free input validation helpers.
// Routes describe the rules for a request body; this module reports every
// failure at once so the user can fix all the fields in one attempt.

const { ApiError } = require('../middleware/error');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isBlank(value) {
    return value === undefined || value === null || String(value).trim() === '';
}

/**
 * Rejects Mongo operator injection such as { "email": { "$gt": "" } }.
 * Only plain scalar values are accepted from a client.
 */
function rejectObjects(body) {
    Object.keys(body || {}).forEach((field) => {
        const value = body[field];
        const isPlainObject =
            value !== null && typeof value === 'object' && !Array.isArray(value);

        if (isPlainObject) {
            throw new ApiError(400, `Invalid value for ${field}`);
        }
    });
}

/**
 * rules: [{ field, label, required, min, max, type, allowed }]
 * type: 'string' (default) | 'email' | 'enum' | 'date'
 */
function validate(rules, body) {
    const errors = [];
    const source = body || {};

    rules.forEach((rule) => {
        const label = rule.label || rule.field;
        const value = source[rule.field];

        if (isBlank(value)) {
            if (rule.required) errors.push(`${label} is required`);
            return;
        }

        const text = String(value).trim();

        if (rule.type === 'email' && !EMAIL_PATTERN.test(text)) {
            errors.push(`${label} must be a valid email address`);
            return;
        }

        if (rule.type === 'enum' && !rule.allowed.includes(text)) {
            errors.push(`${label} must be one of: ${rule.allowed.join(', ')}`);
            return;
        }

        if (rule.type === 'date') {
            const parsed = new Date(value);
            if (Number.isNaN(parsed.getTime())) {
                errors.push(`${label} must be a valid date`);
                return;
            }
            if (rule.notFuture && parsed.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
                errors.push(`${label} cannot be in the future`);
                return;
            }
        }

        if (rule.min && text.length < rule.min) {
            errors.push(`${label} must be at least ${rule.min} characters`);
        }

        if (rule.max && text.length > rule.max) {
            errors.push(`${label} must be at most ${rule.max} characters`);
        }
    });

    if (errors.length > 0) {
        throw new ApiError(400, errors.join('. '));
    }
}

/**
 * Escapes user input before it is used inside a RegExp, so a search for
 * "(" or ".*" cannot break the query or trigger a regex denial of service.
 */
function escapeRegex(text) {
    return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { validate, rejectObjects, escapeRegex, EMAIL_PATTERN };
