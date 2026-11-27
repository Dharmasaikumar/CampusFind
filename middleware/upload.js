// Optional item image upload.
// Multer stores the file on disk under /uploads and only the relative path is
// saved in MongoDB, so the database stays small and the image can be served
// statically by Express.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { ApiError } = require('./error');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_TYPES = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif'
};

const storage = multer.diskStorage({
    destination: (req, file, done) => done(null, UPLOAD_DIR),

    filename: (req, file, done) => {
        // A random name stops the user's own filename from reaching the
        // filesystem, which prevents path traversal and script uploads.
        const extension = ALLOWED_TYPES[file.mimetype] || '.bin';
        done(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`);
    }
});

function fileFilter(req, file, done) {
    if (!ALLOWED_TYPES[file.mimetype]) {
        return done(new ApiError(400, 'Only JPG, PNG, WEBP or GIF images are allowed'));
    }
    return done(null, true);
}

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: Number(process.env.MAX_UPLOAD_MB || 3) * 1024 * 1024,
        files: 1
    }
});

// Deletes a previously stored upload when a listing is removed or its image
// replaced, so orphaned files do not pile up.
function removeUpload(imageUrl) {
    if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;

    const filePath = path.join(UPLOAD_DIR, path.basename(imageUrl));
    fs.promises.unlink(filePath).catch(() => {});
}

module.exports = { upload, removeUpload, UPLOAD_DIR };
