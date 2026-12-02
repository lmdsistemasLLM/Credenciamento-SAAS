const prisma = require('../../../shared/database/prisma');

class LicenseDataRepository {
  async findByLicenseKey(licenseKey) {
    if (!licenseKey) {
      return null;
    }

    return prisma.licenseData.findUnique({
      where: {
        licenseKey
      }
    });
  }

  async findLatest() {
    return prisma.licenseData.findFirst({
      orderBy: {
        updatedAt: 'desc'
      }
    });
  }

  async upsertByLicenseKey(licenseKey, data) {
    return prisma.licenseData.upsert({
      where: {
        licenseKey
      },
      update: data,
      create: {
        licenseKey,
        ...data
      }
    });
  }

  async updateTouchByLicenseKey(licenseKey, data) {
    if (!licenseKey) {
      return null;
    }

    return prisma.licenseData.update({
      where: {
        licenseKey
      },
      data
    });
  }
}

module.exports = new LicenseDataRepository();
