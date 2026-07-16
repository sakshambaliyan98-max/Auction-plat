// ============================================================================
// REFRESH TOKEN MODEL
// ============================================================================
// Why this model exists: JWT access tokens are short-lived (15m) by design --
// if one is stolen, it expires fast. Refresh tokens are long-lived and stored
// server-side so we can revoke them (e.g. on logout or suspicious activity)
// instead of trusting a client-held token indefinitely.
//
// The TTL index on expires_at is a nice upgrade over the old SQL version:
// MongoDB will automatically delete expired refresh token documents in the
// background, so we don't need a separate cleanup job.
// ============================================================================

const mongoose = require('mongoose');
const applyToJSON = require('./_toJSON');
const { Schema } = mongoose;

const refreshTokenSchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    token: { type: String, required: true, unique: true },
    expires_at: { type: Date, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

refreshTokenSchema.index({ user_id: 1 });
// expireAfterSeconds: 0 means "delete exactly at the time stored in expires_at"
refreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

applyToJSON(refreshTokenSchema);

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
