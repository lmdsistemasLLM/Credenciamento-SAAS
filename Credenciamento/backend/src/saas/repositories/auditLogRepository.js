const prisma = require('../../shared/database/prisma');

class AuditLogRepository {
  async create(data) {
    return prisma.auditLog.create({
      data
    });
  }
}

module.exports = new AuditLogRepository();
