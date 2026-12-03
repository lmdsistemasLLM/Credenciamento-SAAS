const licenseValidationService = require('../services/licenseValidationService');
const { toPublicLicenseStatus } = require('../types/licensePublicStatus');

// Liberados sem licenca: rotas da propria licenca, healthcheck e o endpoint
// de sincronizacao do License Control (Parte A).
const EXEMPT_PATH_PREFIXES = [
  '/api/v1/license',
  '/api/license',
  '/api/internal/license-control'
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
  if (isExemptPath(req)) {
    return next();
  }

  try {
    await licenseValidationService.assertAccessAllowed(req.context);
    return next();
  } catch (error) {
    if (error?.statusCode !== 403) {
      return next(error);
    }

    const status = toPublicLicenseStatus(await licenseValidationService.getStatus().catch(() => null));
    return res.status(403).json({
      success: false,
      error: 'LICENSE_BLOCKED',
      code: status?.reason || error.code || 'LICENSE_BLOCKED',
      message: status?.message || 'A licença do sistema não permite o acesso no momento.',
      meta: { requestId: req.context?.requestId || null }
    });
  }
};

module.exports = licenseMiddleware;
module.exports.isExemptPath = isExemptPath;
