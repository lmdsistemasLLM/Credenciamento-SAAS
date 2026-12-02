const prisma = require('../../shared/database/prisma');

class FormRepository {
  async findActiveByEventId(eventId) {
    return prisma.form.findFirst({
      where: {
        eventId,
        isActive: true,
        deletedAt: null
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });
  }

  async findByPublicIdAndTenantId(publicId, tenantId) {
    return prisma.form.findFirst({
      where: {
        publicId,
        tenantId,
        isActive: true,
        deletedAt: null
      }
    });
  }

  async deactivateOtherActiveFormsByEventId(eventId, keepId) {
    return prisma.form.updateMany({
      where: {
        eventId,
        isActive: true,
        deletedAt: null,
        ...(keepId
          ? {
              id: {
                not: keepId
              }
            }
          : {})
      },
      data: {
        isActive: false
      }
    });
  }

  async upsertPrimaryByEventId({
    eventId,
    tenantId,
    name,
    structureJson,
    actorUserId
  }) {
    const existingForm = await this.findActiveByEventId(eventId);

    if (existingForm) {
      const updatedForm = await prisma.form.update({
        where: {
          id: existingForm.id
        },
        data: {
          name,
          structureJson,
          isActive: true,
          updatedById: actorUserId || null,
          deletedAt: null,
          deletedById: null
        }
      });

      await this.deactivateOtherActiveFormsByEventId(eventId, existingForm.id);
      return updatedForm;
    }

    return prisma.form.create({
      data: {
        tenantId,
        eventId,
        name,
        structureJson,
        isActive: true,
        createdById: actorUserId || null,
        updatedById: actorUserId || null
      }
    });
  }
}

module.exports = new FormRepository();
