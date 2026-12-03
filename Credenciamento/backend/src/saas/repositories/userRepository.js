const prisma = require('../../shared/database/prisma');

const userInclude = {
  tenant: true,
  role: {
    include: {
      permissions: {
        include: {
          permission: true
        }
      }
    }
  }
};

class UserRepository {
  async findByEmailAndTenant(email, tenantId) {
    return prisma.user.findFirst({
      where: {
        email,
        tenantId,
        deletedAt: null
      },
      include: userInclude
    });
  }

  // Login com link unico: todos os usuarios ativos com este e-mail, em qualquer empresa
  async findActiveByEmailAnyTenant(email) {
    return prisma.user.findMany({
      where: {
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
        isActive: true
      },
      include: userInclude,
      orderBy: { id: 'asc' }
    });
  }

  async findGlobalByEmail(email) {
    return prisma.user.findFirst({
      where: {
        email,
        tenantId: null,
        deletedAt: null
      },
      include: userInclude
    });
  }

  async findByPublicId(publicId) {
    return prisma.user.findFirst({
      where: {
        publicId,
        deletedAt: null
      },
      include: userInclude
    });
  }

  async findById(id) {
    return prisma.user.findFirst({
      where: {
        id,
        deletedAt: null
      },
      include: userInclude
    });
  }

  async updateLastLoginAt(userId, lastLoginAt) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        lastLoginAt,
        updatedAt: lastLoginAt
      }
    });
  }
}

module.exports = new UserRepository();
