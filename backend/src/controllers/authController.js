// ============================================================================
// AUTH CONTROLLER
// ============================================================================

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const asyncHandler = require('../utils/asyncHandler');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require('../utils/jwt');

const SALT_ROUNDS = 12; // 12 is the current practical floor for bcrypt -- enough
                        // cost to resist brute force, not so much it slows login.

// ----------------------------------------------------------------------------
// POST /api/auth/register
// ----------------------------------------------------------------------------
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await User.create({ name, email, password_hash: passwordHash });

  const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role, created_at: user.created_at };
  const accessToken = generateAccessToken(safeUser);
  const refreshToken = generateRefreshToken(safeUser);

  await storeRefreshToken(user.id, refreshToken);

  res.status(201).json({ user: safeUser, accessToken, refreshToken });
});

// ----------------------------------------------------------------------------
// POST /api/auth/login
// ----------------------------------------------------------------------------
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });

  // Deliberately identical error for "no such user" and "wrong password" --
  // distinguishing them lets an attacker enumerate valid emails.
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  const accessToken = generateAccessToken(safeUser);
  const refreshToken = generateRefreshToken(safeUser);

  await storeRefreshToken(user.id, refreshToken);

  res.json({ user: safeUser, accessToken, refreshToken });
});

// ----------------------------------------------------------------------------
// POST /api/auth/refresh
// Exchanges a valid, non-revoked refresh token for a new access token.
// ----------------------------------------------------------------------------
const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ error: 'Refresh token required' });
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired refresh token' });
  }

  // Confirm the token hasn't been revoked (e.g. via logout) -- this is exactly
  // why refresh tokens live in the DB instead of just trusting the JWT signature.
  const stored = await RefreshToken.findOne({
    token: refreshToken,
    user_id: decoded.id,
    expires_at: { $gt: new Date() },
  });
  if (!stored) {
    return res.status(401).json({ error: 'Refresh token revoked or expired' });
  }

  const user = await User.findById(decoded.id).select('_id role');
  if (!user) {
    return res.status(401).json({ error: 'User no longer exists' });
  }

  const accessToken = generateAccessToken({ id: user.id, role: user.role });
  res.json({ accessToken });
});

// ----------------------------------------------------------------------------
// POST /api/auth/logout
// Revokes a refresh token so it can no longer be exchanged for access tokens.
// ----------------------------------------------------------------------------
const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    await RefreshToken.deleteOne({ token: refreshToken });
  }
  res.status(204).send();
});

// ----------------------------------------------------------------------------
// GET /api/auth/profile  (protected)
// ----------------------------------------------------------------------------
const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('name email role created_at');
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({ user });
});

// ----------------------------------------------------------------------------
// Helper: persist a refresh token so /refresh and /logout can validate/revoke it
// ----------------------------------------------------------------------------
async function storeRefreshToken(userId, token) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // matches JWT_REFRESH_EXPIRES_IN=7d

  await RefreshToken.create({ user_id: userId, token, expires_at: expiresAt });
}

module.exports = { register, login, refresh, logout, getProfile };
