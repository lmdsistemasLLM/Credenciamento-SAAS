const licenseValidationService = require('../services/licenseValidationService');

const EXEMPT_PATH_PREFIXES = [
  '/api/v1/license'
];

const EXEMPT_EXACT_PATHS = new Set([
  '/api/health'
]);

const isExemptPath = (req) => {
  const requestPath = req.path || req.originalUrl || '';

  if (EXEMPT_EXACT_PATHS.has(requestPath)) {
    return true;
  }

  return EXEMPT_PATH_PREFIXES.some((prefix) => requestPath.startsWith(prefix));
};

const licenseMiddleware = async (req, res, next) => {
  try {
    if (isExemptPath(req)) {
      return next();
    }

    await licenseValidationService.assertAccessAllowed(req.context);
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = licenseMiddleware;
