// ============================================================================
// VALIDATION MIDDLEWARE
// ============================================================================
// A single reusable "run these validators, then check for errors" wrapper.
// Keeps controllers focused on business logic instead of manual field checks.
// Usage: router.post('/register', validate(registerRules), register)
// ============================================================================

const { validationResult } = require('express-validator');

const validate = (validations) => {
  return async (req, res, next) => {
    await Promise.all(validations.map((validation) => validation.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) {
      return next();
    }

    return res.status(400).json({ errors: errors.array().map((e) => e.msg) });
  };
};

module.exports = validate;
