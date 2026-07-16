// ============================================================================
// ASYNC HANDLER
// ============================================================================
// Express does not catch rejected promises from async route handlers by
// default — an unhandled rejection in an async controller would hang the
// request instead of triggering our error middleware. Wrapping every async
// controller in this saves writing try/catch in each one; any thrown error
// (or rejected promise) is forwarded to next(), landing in the centralized
// error handler in app.js.
// ============================================================================

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
