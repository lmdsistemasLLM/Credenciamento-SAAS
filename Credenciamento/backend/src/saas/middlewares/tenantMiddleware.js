const tenantContextService = require('../services/tenantContextService');

const tenantMiddleware = (options = {}) => {
  return async (req, res, next) => {
    try {
      await tenantContextService.resolveTenantForRequest(req, options);
      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = tenantMiddleware;
