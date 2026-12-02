const prisma = require('../../shared/database/prisma');

class EventLayoutRepository {
  async upsertByEventId({ eventId, tenantId, configuration, actorUserId }) {
    return prisma.eventLayout.upsert({
      where: {
        eventId
      },
      update: {
        configuration,
        updatedById: actorUserId || null,
        deletedAt: null,
        deletedById: null
      },
      create: {
        eventId,
        tenantId,
        configuration,
        createdById: actorUserId || null,
        updatedById: actorUserId || null
      }
    });
  }
}

module.exports = new EventLayoutRepository();
