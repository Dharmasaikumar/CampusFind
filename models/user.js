
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        studentName: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
            minlength: [3, 'Name must be at least 3 characters'],
            maxlength: [60, 'Name must be at most 60 characters']
        },

        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please provide a valid email address']
        },

        // The bcrypt hash only. The plain password is never stored.
        passwordHash: {
            type: String,
            required: true,
            select: false
        },

        department: {
            type: String,
            trim: true,
            maxlength: 80,
            default: ''
        }
    },
    {
        timestamps: true
    }
);

// Shape sent to the browser - deliberately excludes passwordHash.
userSchema.methods.toSafeJSON = function toSafeJSON() {
    return {
        id: this._id,
        studentName: this.studentName,
        email: this.email,
        department: this.department,
        createdAt: this.createdAt
    };
};

const User = mongoose.model('User', userSchema);

module.exports = User;
