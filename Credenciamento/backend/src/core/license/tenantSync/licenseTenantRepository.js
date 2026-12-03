const prisma = require('../../../shared/database/prisma');

const DEFAULT_SETTINGS = {
  timezone: 'America/Sao_Paulo',
  locale: 'pt-BR',
  currency: 'BRL',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: 'HH:mm'
};

module.exports = {
  findByLicenseControlId(licenseControlTenantId) {
    return prisma.tenant.findFirst({ where: { licenseControlTenantId } });
  },

  findUnlinkedByCnpj(cnpj) {
    return prisma.tenant.findFirst({
      where: { cnpj, licenseControlTenantId: null, deletedAt: null },
      orderBy: { id: 'asc' }
    });
  },

  async slugExists(slug) {
    return Boolean(await prisma.tenant.findUnique({ where: { slug }, select: { id: true } }));
  },

  update(id, data) {
    return prisma.tenant.update({ where: { id }, data });
  },

  create(data) {
    return prisma.tenant.create({
      data: { ...data, settings: { create: DEFAULT_SETTINGS } }
    });
  }
};
