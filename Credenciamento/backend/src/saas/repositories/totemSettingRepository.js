const prisma = require('../../shared/database/prisma');

class TotemSettingRepository {
  async findByEventIdAndTenantId(eventId, tenantId) {
    return prisma.totemSetting.findFirst({
      where: {
        eventId,
        tenantId,
        deletedAt: null
      }
    });
  }

  async upsertByEventId({
    eventId,
    tenantId,
    layoutJson,
    useLabelPrint,
    labelConfigJson,
    printerConfigJson,
    actorUserId
  }) {
    return prisma.totemSetting.upsert({
      where: {
        eventId
      },
      create: {
        eventId,
        tenantId,
        layoutJson,
        useLabelPrint,
        labelConfigJson,
        printerConfigJson,
        createdById: actorUserId || null,
        updatedById: actorUserId || null
      },
      update: {
        layoutJson,
        useLabelPrint,
        labelConfigJson,
        printerConfigJson,
        updatedById: actorUserId || null,
        deletedAt: null,
        deletedById: null
      }
    });
  }

  async updatePrinterConfigById(id, printerConfigJson) {
    return prisma.totemSetting.update({
      where: { id },
      data: { printerConfigJson }
    });
  }
}

module.exports = new TotemSettingRepository();
