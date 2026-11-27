// Central error handling.
// Every route either returns a response or calls next(error), so the client
// always receives the same JSON envelope: { success: false, message }.

class ApiError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

// Wraps an async route handler so a rejected promise reaches Express'
// error handler instead of leaving the request hanging.
function asyncHandler(handler) {
    return function wrapped(req, res, next) {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}

function notFound(req, res, next) {
    next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(error, req, res, next) {
    let statusCode = error.statusCode || 500;
    let message = error.message || 'Internal server error';

    // Mongoose: malformed ObjectId in the URL, e.g. /api/items/123
    if (error.name === 'CastError') {
        statusCode = 400;
        message = `Invalid value for ${error.path}`;
    }

    // Mongoose: schema validation failure
    if (error.name === 'ValidationError') {
        statusCode = 400;
        message = 'Validation failed: ' +
            Object.values(error.errors)
                .map((fieldError) => fieldError.message)
                .join('; ');
    }

    // Mongoose: duplicate key (email already registered, duplicate claim)
    if (error.code === 11000) {
        statusCode = 409;
        message = error.keyPattern && error.keyPattern.email
            ? 'An account with this email already exists'
            : 'This record already exists';
    }

    // Multer: uploaded file too large
    if (error.code === 'LIMIT_FILE_SIZE') {
        statusCode = 400;
        message = `Image is too large. Maximum size is ${process.env.MAX_UPLOAD_MB || 3} MB`;
    }

    // Multer: unexpected field name in the multipart form
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        statusCode = 400;
        message = `Unexpected file field "${error.field}". Use the field name "image".`;
    }

    if (statusCode >= 500) {
        console.error('[error]', error);
    }

    res.status(statusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === 'development' && statusCode >= 500
            ? { stack: error.stack }
            : {})
    });
}

module.exports = { ApiError, asyncHandler, notFound, errorHandler };
