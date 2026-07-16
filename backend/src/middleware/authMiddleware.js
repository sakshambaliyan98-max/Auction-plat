// ============================================================================
// AUTH MIDDLEWARE
// ============================================================================
// `protect`: verifies the access token on the Authorization header and
// attaches the decoded payload to req.user. Any route that needs a logged-in
// user puts this in its middleware chain.
//
// `requireRole`: a second layer — AFTER `protect` runs, this checks req.user.role
// against an allowlist. Route example: router.delete('/:id', protect,
// requireRole('admin'), deleteAuction).
//
// Why two separate middlewares instead of one: `protect` alone is enough for
// "must be logged in" routes (e.g. placing a bid). `requireRole` is only
// needed for admin-only routes (e.g. deleting any user's auction). Keeping
// them separate avoids passing role lists into every route that doesn't
// care about roles at all.
// ============================================================================

const { verifyAccessToken } = require('../utils/jwt');

function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded; // { id, role }
    next();
  } catch (err) {
    // Covers both expired and malformed/invalid tokens
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { protect, requireRole };
