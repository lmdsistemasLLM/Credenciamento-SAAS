const prisma = require('../../shared/database/prisma');

class CheckinRepository {
  async existsByEventId(eventId) {
    const total = await prisma.checkin.count({
      where: {
        eventId,
        deletedAt: null
      }
    });

    return total > 0;
  }

  async findLatestByRegistrantAndEvent({ registrantId, eventId }) {
    return prisma.checkin.findFirst({
      where: {
        registrantId,
        eventId,
        deletedAt: null
      },
      orderBy: {
        checkedInAt: 'desc'
      }
    });
  }

  async create(data) {
    return prisma.checkin.create({
      data
    });
  }
}

module.exports = new CheckinRepository();
