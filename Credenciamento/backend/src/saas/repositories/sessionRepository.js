const prisma = require('../../shared/database/prisma');

class SessionRepository {
  async create(data) {
    return prisma.userSession.create({
      data
    });
  }

  async findByPublicId(publicId) {
    if (!publicId) {
      return null;
    }

    return prisma.userSession.findFirst({
      where: {
        publicId,
        deletedAt: null
      },
      include: {
        tenant: true
      }
    });
  }

  async findByRefreshTokenHash(refreshTokenHash) {
    return prisma.userSession.findFirst({
      where: {
        refreshTokenHash,
        deletedAt: null
      },
      include: {
        tenant: true
      }
    });
  }

  async updateActivityAndToken(sessionId, data) {
    return prisma.userSession.update({
      where: { id: sessionId },
      data
    });
  }

  async revokeById(sessionId, actorUserId) {
    const revokedAt = new Date();

    return prisma.userSession.update({
      where: { id: sessionId },
      data: {
        revokedAt,
        updatedById: actorUserId || null
      }
    });
  }

  async listByUserId(userId, tenantId) {
    return prisma.userSession.findMany({
      where: {
        userId,
        tenantId: tenantId || undefined,
        deletedAt: null
      },
      include: {
        tenant: true
      },
      orderBy: {
        lastActivity: 'desc'
      }
    });
  }
}

module.exports = new SessionRepository();
