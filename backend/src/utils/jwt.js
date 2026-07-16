// ============================================================================
// JWT UTILITIES
// ============================================================================
// Two token types, two purposes:
//   - Access token: short-lived (15m), sent with every API request, verified
//     on every protected route. If stolen, the damage window is small.
//   - Refresh token: long-lived (7d), used ONLY to mint a new access token
//     when the old one expires. Stored in the DB (refresh_tokens table) so it
//     can be revoked server-side — a bare JWT can't be "deleted" once issued,
//     but a DB row can.
// ============================================================================

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

function generateAccessToken(user) {
  // Keep the payload minimal — id and role are all any route needs to
  // authorize a request. Never put password_hash or email in here.
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
}

function generateRefreshToken(user) {
  // `jti` (JWT ID) is a random nonce. Without it, two refresh tokens issued
  // for the same user within the same second would have an identical
  // payload + iat + exp, producing an IDENTICAL signature — which collides
  // with the UNIQUE constraint on refresh_tokens.token. This bit me during
  // testing: registering then immediately logging in (same second) threw a
  // duplicate-key error. The jti guarantees uniqueness regardless of timing.
  return jwt.sign(
    { id: user.id, jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
