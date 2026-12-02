const licenseLogRepository = require('../repositories/licenseLogRepository');

class LicenseLogService {
  async record(eventType, options = {}) {
    try {
      return await licenseLogRepository.create({
        eventType,
        status: options.status || null,
        source: options.source || 'system',
        message: options.message || null,
        details: options.details || null,
        requestId: options.requestId || null
      });
    } catch (error) {
      console.error('[LicenseLogWriteError]', error.message);
      return null;
    }
  }

  async listPaginated({ page, limit }) {
    return licenseLogRepository.listPaginated({ page, limit });
  }
}

module.exports = new LicenseLogService();
