const prisma = require('../../shared/database/prisma');

class TenantSettingRepository {
  async findByTenantId(tenantId) {
    return prisma.tenantSetting.findFirst({
      where: {
        tenantId,
        deletedAt: null
      }
    });
  }

  async upsertByTenantId(tenantId, data, actorUserId) {
    return prisma.tenantSetting.upsert({
      where: {
        tenantId
      },
      update: {
        ...data,
        updatedById: actorUserId || null
      },
      create: {
        tenantId,
        ...data,
        createdById: actorUserId || null,
        updatedById: actorUserId || null
      }
    });
  }
}

module.exports = new TenantSettingRepository();
