const prisma = require('../../shared/database/prisma');

const tenantInclude = {
  settings: true
};

class TenantRepository {
  async findByCustomDomain(customDomain) {
    if (!customDomain) {
      return null;
    }

    return prisma.tenant.findFirst({
      where: {
        customDomain,
        deletedAt: null
      },
      include: tenantInclude
    });
  }

  async findBySubdomain(subdomain) {
    if (!subdomain) {
      return null;
    }

    return prisma.tenant.findFirst({
      where: {
        subdomain,
        deletedAt: null
      },
      include: tenantInclude
    });
  }

  async findBySlug(slug) {
    if (!slug) {
      return null;
    }

    return prisma.tenant.findFirst({
      where: {
        slug,
        deletedAt: null
      },
      include: tenantInclude
    });
  }

  async findById(id) {
    if (!id) {
      return null;
    }

    return prisma.tenant.findFirst({
      where: {
        id,
        deletedAt: null
      },
      include: tenantInclude
    });
  }

  async findByPublicId(publicId) {
    if (!publicId) {
      return null;
    }

    return prisma.tenant.findFirst({
      where: {
        publicId,
        deletedAt: null
      },
      include: tenantInclude
    });
  }

  async updateSubdomain(id, subdomain, actorUserId) {
    return prisma.tenant.update({
      where: { id },
      data: { subdomain, updatedById: actorUserId || null },
      include: tenantInclude
    });
  }
}

module.exports = new TenantRepository();
