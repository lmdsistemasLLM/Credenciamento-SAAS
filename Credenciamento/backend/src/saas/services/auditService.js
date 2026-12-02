const auditLogRepository = require('../repositories/auditLogRepository');

const normalizeJson = (value) => {
  if (value === undefined || value === null) {
    return null;
  }

  return JSON.parse(JSON.stringify(value));
};

class AuditService {
  async log({
    action,
    entityName,
    entityPublicId = null,
    beforeData = null,
    afterData = null,
    tenantId = null,
    userId = null,
    sessionId = null,
    requestContext = null
  }) {
    try {
      return await auditLogRepository.create({
        tenantId: tenantId || requestContext?.tenant?.internalId || null,
        userId: userId || requestContext?.user?.internalId || null,
        sessionId: sessionId || requestContext?.session?.internalId || null,
        action,
        entityName,
        entityPublicId,
        beforeData: normalizeJson(beforeData),
        afterData: normalizeJson(afterData),
        requestId: requestContext?.requestId || null,
        endpoint: requestContext?.endpoint || null,
        httpMethod: requestContext?.httpMethod || null,
        statusCode: requestContext?.statusCode || null,
        durationMs: requestContext?.getDurationMs
          ? requestContext.getDurationMs()
          : requestContext?.durationMs || null,
        ip: requestContext?.ip || null,
        userAgent: requestContext?.userAgent || null,
        browser: requestContext?.browser || null,
        operatingSystem: requestContext?.operatingSystem || null
      });
    } catch (error) {
      console.error('[AuditService] Erro ao registrar auditoria:', error);
      return null;
    }
  }
}

module.exports = new AuditService();
