const prisma = require('../../../shared/database/prisma');

class LicenseLogRepository {
  async create(data) {
    return prisma.licenseLog.create({
      data
    });
  }

  async listPaginated({ page, limit }) {
    const [items, total] = await prisma.$transaction([
      prisma.licenseLog.findMany({
        orderBy: {
          createdAt: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.licenseLog.count()
    ]);

    return {
      items,
      total
    };
  }
}

module.exports = new LicenseLogRepository();
