// ============================================================================
// USER MODEL
// ============================================================================
// Why this model exists: stores identity + auth credentials + role for
// access control (user vs admin). Every other model refers back to this one.
// ============================================================================

const mongoose = require('mongoose');
const applyToJSON = require('./_toJSON');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    // unique: true also builds the index that supports fast lookup during
    // login (email is the login identifier) -- equivalent to the old
    // idx_users_email index.
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 150,
    },
    password_hash: { type: String, required: true }, // bcrypt hash, never plaintext
    watchlist: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Auction' }], select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

applyToJSON(userSchema);

module.exports = mongoose.model('User', userSchema);
