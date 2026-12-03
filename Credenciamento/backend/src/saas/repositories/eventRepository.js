const prisma = require('../../shared/database/prisma');

class EventRepository {
  async findPaginatedByTenant({ tenantId, page, limit, search, orderBy, order }) {
    const where = {
      tenantId,
      deletedAt: null,
      ...(search ? {
        OR: [
          {
            name: {
              contains: search,
              mode: 'insensitive'
            }
          },
          {
            description: {
              contains: search,
              mode: 'insensitive'
            }
          }
        ]
      } : {})
    };

    const [items, total] = await prisma.$transaction([
      prisma.event.findMany({
        where,
        orderBy: {
          [orderBy]: order
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.event.count({ where })
    ]);

    return { items, total };
  }

  // Inscritos e presentes (pessoas distintas com check-in) de cada evento da lista.
  async countStatsByEventIds(eventIds = []) {
    if (!eventIds.length) {
      return new Map();
    }

    const [registrants, checkins] = await Promise.all([
      prisma.registrant.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, deletedAt: null },
        _count: { _all: true }
      }),
      prisma.checkin.groupBy({
        by: ['eventId', 'registrantId'],
        where: { eventId: { in: eventIds }, deletedAt: null }
      })
    ]);

    const stats = new Map(eventIds.map((id) => [id, { registrations: 0, checkins: 0 }]));
    registrants.forEach((row) => { stats.get(row.eventId).registrations = row._count._all; });
    checkins.forEach((row) => { stats.get(row.eventId).checkins += 1; });
    return stats;
  }

  async create(data) {
    return prisma.event.create({
      data
    });
  }

  async duplicateWithConfiguration({
    sourcePublicId,
    tenantId,
    name,
    actorUserId
  }) {
    return prisma.$transaction(async (tx) => {
      const source = await tx.event.findFirst({
        where: {
          publicId: sourcePublicId,
          tenantId,
          deletedAt: null
        },
        include: {
          layout: true,
          forms: {
            where: { deletedAt: null },
            orderBy: { updatedAt: 'desc' }
          },
          totemSetting: true
        }
      });

      if (!source) {
        return null;
      }

      const cloneJson = (value) => (
        value === undefined || value === null
          ? value ?? null
          : JSON.parse(JSON.stringify(value))
      );

      const duplicatedEvent = await tx.event.create({
        data: {
          tenantId,
          name,
          description: source.description,
          status: 'draft',
          startsAt: source.startsAt,
          endsAt: source.endsAt,
          isActive: false,
          eventMode: source.eventMode,
          postalCode: source.postalCode,
          addressLine: source.addressLine,
          addressNumber: source.addressNumber,
          district: source.district,
          city: source.city,
          state: source.state,
          addressJson: cloneJson(source.addressJson),
          contactJson: cloneJson(source.contactJson),
          eventImageUrl: source.eventImageUrl,
          onlineUrl: source.onlineUrl,
          registrationsEnabled: source.registrationsEnabled,
          registrationStartsAt: source.registrationStartsAt,
          registrationEndsAt: source.registrationEndsAt,
          participantLimit: source.participantLimit,
          autoApproveRegistrations: source.autoApproveRegistrations,
          cancelReason: null,
          cancelInternalNote: null,
          cancelledAt: null,
          cancelledById: null,
          createdById: actorUserId || null,
          updatedById: actorUserId || null
        }
      });

      let credentialingCopied = false;
      let formCopied = false;
      let totemCopied = false;

      if (source.layout && !source.layout.deletedAt) {
        await tx.eventLayout.create({
          data: {
            eventId: duplicatedEvent.id,
            tenantId,
            configuration: cloneJson(source.layout.configuration) || {},
            createdById: actorUserId || null,
            updatedById: actorUserId || null
          }
        });
        credentialingCopied = true;
      }

      const sourceForm = source.forms.find((form) => form.isActive)
        || source.forms[0]
        || null;

      if (sourceForm) {
        await tx.form.create({
          data: {
            tenantId,
            eventId: duplicatedEvent.id,
            name: `${name} - Formulario publico`,
            structureJson: cloneJson(sourceForm.structureJson) || [],
            isActive: true,
            createdById: actorUserId || null,
            updatedById: actorUserId || null
          }
        });
        formCopied = true;
      }

      if (source.totemSetting && !source.totemSetting.deletedAt) {
        await tx.totemSetting.create({
          data: {
            tenantId,
            eventId: duplicatedEvent.id,
            layoutJson: cloneJson(source.totemSetting.layoutJson) || {},
            useLabelPrint: Boolean(source.totemSetting.useLabelPrint),
            labelConfigJson: cloneJson(source.totemSetting.labelConfigJson),
            printerConfigJson: cloneJson(source.totemSetting.printerConfigJson),
            createdById: actorUserId || null,
            updatedById: actorUserId || null
          }
        });
        totemCopied = true;
      }

      return {
        event: duplicatedEvent,
        copied: {
          credentialing: credentialingCopied || formCopied,
          layout: credentialingCopied,
          form: formCopied,
          totem: totemCopied
        }
      };
    });
  }

  async updateById(id, data) {
    return prisma.event.update({
      where: { id },
      data
    });
  }

  async softDeleteById(id, actorUserId) {
    return prisma.event.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: actorUserId,
        updatedById: actorUserId,
        isActive: false,
        registrationsEnabled: false
      }
    });
  }

  async deleteById(id) {
    return prisma.event.delete({
      where: { id }
    });
  }

  async findPublicWithRelationsByPublicIdAndTenantId(publicId, tenantId) {
    return prisma.event.findFirst({
      where: {
        publicId,
        tenantId,
        deletedAt: null
      },
      include: {
        layout: true,
        forms: {
          where: {
            isActive: true,
            deletedAt: null
          },
          orderBy: {
            updatedAt: 'desc'
          }
        }
      }
    });
  }

  async findPublicActiveByTenantId(tenantId) {
    return prisma.event.findMany({
      where: {
        tenantId,
        isActive: true,
        status: 'active',
        deletedAt: null
      },
      include: {
        layout: true,
        forms: {
          where: {
            isActive: true,
            deletedAt: null
          },
          orderBy: {
            updatedAt: 'desc'
          }
        }
      },
      orderBy: {
        startsAt: 'asc'
      }
    });
  }

  async findByPublicIdAndTenantId(publicId, tenantId) {
    return prisma.event.findFirst({
      where: {
        publicId,
        tenantId,
        deletedAt: null
      }
    });
  }

  async findTenantByPublicId(publicId) {
    const event = await prisma.event.findFirst({
      where: {
        publicId,
        deletedAt: null
      },
      select: {
        tenant: true
      }
    });

    return event?.tenant || null;
  }

  async findWithConfigByPublicIdAndTenantId(publicId, tenantId) {
    return prisma.event.findFirst({
      where: {
        publicId,
        tenantId,
        deletedAt: null
      },
      include: {
        layout: true,
        forms: {
          where: {
            deletedAt: null
          },
          orderBy: {
            updatedAt: 'desc'
          }
        }
      }
    });
  }
}

module.exports = new EventRepository();
