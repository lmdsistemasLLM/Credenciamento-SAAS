const prisma = require('../../shared/database/prisma');

class TotemFormRepository {
  async findByEventIdAndTenantId(eventId, tenantId) {
    return prisma.form.findMany({
      where: {
        eventId,
        tenantId,
        deletedAt: null
      },
      orderBy: [
        { isActive: 'desc' },
        { id: 'asc' }
      ]
    });
  }
}

module.exports = new TotemFormRepository();
