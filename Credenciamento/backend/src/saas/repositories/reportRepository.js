const prisma = require('../../shared/database/prisma');
const { normalizarDocumento } = require('../../shared/documents/documento');

function buildWhere({ tenantId, eventId, filters }) {
  return {
    tenantId,
    eventId,
    deletedAt: null,
    ...(filters.search ? {
      OR: [
        ...['name', 'cpf', 'phone', 'email', 'company'].map((field) => ({
          [field]: { contains: filters.search, mode: 'insensitive' }
        })),
        // CPF/CNPJ digitado com pontuacao ou letras minusculas.
        ...(normalizarDocumento(filters.search) ? ['cpf', 'cnpj'].map((field) => ({
          [field]: { contains: normalizarDocumento(filters.search), mode: 'insensitive' }
        })) : [])
      ]
    } : {}),
    ...(filters.registrationStatus ? { status: filters.registrationStatus } : {}),
    ...(filters.registeredFrom || filters.registeredTo ? {
      registeredAt: {
        ...(filters.registeredFrom ? { gte: new Date(filters.registeredFrom) } : {}),
        ...(filters.registeredTo ? { lte: new Date(filters.registeredTo) } : {})
      }
    } : {}),
    ...(filters.checkinStatus === 'checked_in' ? {
      checkins: { some: { deletedAt: null } }
    } : {}),
    ...(filters.checkinStatus === 'not_checked_in' ? {
      checkins: { none: { deletedAt: null } }
    } : {})
  };
}

class ReportRepository {
  async findEventWithForm({ tenantId, eventPublicId }) {
    return prisma.event.findFirst({
      where: { publicId: eventPublicId, tenantId, deletedAt: null },
      include: {
        forms: {
          where: { isActive: true, deletedAt: null },
          orderBy: { updatedAt: 'desc' },
          take: 1
        }
      }
    });
  }

  async findPaginated({ tenantId, eventId, filters, page, limit, sortBy, sortOrder }) {
    const where = buildWhere({ tenantId, eventId, filters });
    const include = {
      form: true,
      checkins: {
        where: { deletedAt: null },
        orderBy: { checkedInAt: 'desc' },
        take: 1
      }
    };
    const [items, total] = await prisma.$transaction([
      prisma.registrant.findMany({
        where,
        include,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.registrant.count({ where })
    ]);

    return { items, total };
  }

  async findForExport({ tenantId, eventId, filters, sortBy, sortOrder, limit = 10000 }) {
    return prisma.registrant.findMany({
      where: buildWhere({ tenantId, eventId, filters }),
      include: {
        form: true,
        checkins: {
          where: { deletedAt: null },
          orderBy: { checkedInAt: 'desc' },
          take: 1
        }
      },
      orderBy: { [sortBy]: sortOrder },
      take: limit
    });
  }
}

module.exports = new ReportRepository();
