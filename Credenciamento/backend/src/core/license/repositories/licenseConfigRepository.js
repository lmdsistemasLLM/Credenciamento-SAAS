const prisma = require('../../../shared/database/prisma');

class LicenseConfigRepository {
  async findCurrent() {
    return prisma.licenseConfig.findFirst({
      orderBy: {
        updatedAt: 'desc'
      }
    });
  }

  async upsertCurrent(data) {
    const current = await this.findCurrent();

    if (current) {
      return prisma.licenseConfig.update({
        where: { id: current.id },
        data
      });
    }

    return prisma.licenseConfig.create({
      data
    });
  }
}

module.exports = new LicenseConfigRepository();
