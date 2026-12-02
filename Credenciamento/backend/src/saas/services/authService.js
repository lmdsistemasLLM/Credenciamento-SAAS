const {
  AuthenticationError,
  AuthorizationError,
  NotFoundError
} = require('../../shared/errors');
const { comparePassword } = require('../../shared/auth/passwordService');
const {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  getRefreshTokenExpiresAt
} = require('../../shared/auth/tokenService');
const { emitDomainEvent } = require('../../shared/events/domainEvents');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const tenantRepository = require('../repositories/tenantRepository');
const {
  extractPermissionCodes,
  toAuthResultDto,
  toSessionDto
} = require('../dtos/authDto');

class AuthService {
  async login({ email, senha, tenant, requestContext }) {
    let user = null;

    if (tenant?.id) {
      user = await userRepository.findByEmailAndTenant(email, tenant.id);
    }

    if (!user) {
      user = await userRepository.findGlobalByEmail(email);
    }

    if (!user || !user.isActive || user.deletedAt) {
      throw new AuthenticationError(
        'Credenciais invalidas ou usuario inativo.',
        [],
        { code: 'INVALID_CREDENTIALS' }
      );
    }

    if (
      tenant?.id
      && user.tenantId
      && user.tenantId !== tenant.id
      && user.role.slug !== 'super-admin'
    ) {
      throw new AuthenticationError(
        'Credenciais invalidas para o tenant informado.',
        [],
        { code: 'INVALID_TENANT_CREDENTIALS' }
      );
    }

    const senhaValida = await comparePassword(senha, user.passwordHash);

    if (!senhaValida) {
      throw new AuthenticationError(
        'Credenciais invalidas.',
        [],
        { code: 'INVALID_CREDENTIALS' }
      );
    }

    const actingTenant = tenant || user.tenant || null;
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const expiresAt = getRefreshTokenExpiresAt();
    const permissionCodes = extractPermissionCodes(user);
    const now = new Date();

    const createdSession = await sessionRepository.create({
      tenantId: actingTenant?.id || user.tenantId || null,
      userId: user.id,
      refreshTokenHash,
      device: requestContext?.device || null,
      browser: requestContext?.browser || null,
      operatingSystem: requestContext?.operatingSystem || null,
      ip: requestContext?.ip || null,
      userAgent: requestContext?.userAgent || null,
      lastActivity: now,
      expiresAt,
      createdById: user.id,
      updatedById: user.id
    });

    await userRepository.updateLastLoginAt(user.id, now);
    user.lastLoginAt = now;

    const session = {
      ...createdSession,
      tenant: actingTenant
    };

    const accessToken = signAccessToken({
      userPublicId: user.publicId,
      sessionPublicId: session.publicId,
      tenantPublicId: actingTenant?.publicId || null,
      roleSlug: user.role.slug,
      permissions: permissionCodes
    });

    emitDomainEvent('auth.logged_in', {
      user,
      tenant: actingTenant,
      session,
      requestContext
    });

    return toAuthResultDto({
      accessToken,
      refreshToken,
      user,
      tenant: actingTenant,
      session
    });
  }

  async refreshSession({ refreshToken, tenant, requestContext }) {
    if (!refreshToken) {
      throw new AuthenticationError(
        'Refresh token nao informado.',
        [],
        { code: 'REFRESH_TOKEN_MISSING' }
      );
    }

    const refreshTokenHash = hashRefreshToken(refreshToken);
    const session = await sessionRepository.findByRefreshTokenHash(refreshTokenHash);

    if (!session) {
      throw new AuthenticationError(
        'Refresh token invalido.',
        [],
        { code: 'INVALID_REFRESH_TOKEN' }
      );
    }

    if (session.revokedAt) {
      throw new AuthenticationError(
        'A sessao informada ja foi revogada.',
        [],
        { code: 'SESSION_REVOKED' }
      );
    }

    if (session.expiresAt <= new Date()) {
      throw new AuthenticationError(
        'A sessao expirou e exige novo login.',
        [],
        { code: 'SESSION_EXPIRED' }
      );
    }

    if (tenant?.id && session.tenantId && tenant.id !== session.tenantId) {
      throw new AuthenticationError(
        'A sessao nao pertence ao tenant informado.',
        [],
        { code: 'SESSION_TENANT_MISMATCH' }
      );
    }

    const user = await userRepository.findById(session.userId);

    if (!user || !user.isActive || user.deletedAt) {
      throw new AuthenticationError(
        'O usuario da sessao nao esta mais ativo.',
        [],
        { code: 'SESSION_USER_INACTIVE' }
      );
    }

    const actingTenant = tenant
      || (session.tenantId ? await tenantRepository.findById(session.tenantId) : null)
      || user.tenant
      || null;
    const newRefreshToken = generateRefreshToken();
    const newRefreshTokenHash = hashRefreshToken(newRefreshToken);
    const expiresAt = getRefreshTokenExpiresAt();
    const now = new Date();
    const permissionCodes = extractPermissionCodes(user);

    const updatedSession = await sessionRepository.updateActivityAndToken(session.id, {
      refreshTokenHash: newRefreshTokenHash,
      browser: requestContext?.browser || session.browser,
      device: requestContext?.device || session.device,
      operatingSystem: requestContext?.operatingSystem || session.operatingSystem,
      ip: requestContext?.ip || session.ip,
      userAgent: requestContext?.userAgent || session.userAgent,
      lastActivity: now,
      expiresAt,
      updatedById: user.id
    });

    const hydratedSession = {
      ...updatedSession,
      tenant: actingTenant
    };

    const accessToken = signAccessToken({
      userPublicId: user.publicId,
      sessionPublicId: hydratedSession.publicId,
      tenantPublicId: actingTenant?.publicId || null,
      roleSlug: user.role.slug,
      permissions: permissionCodes
    });

    emitDomainEvent('auth.refreshed', {
      user,
      tenant: actingTenant,
      session: hydratedSession,
      requestContext
    });

    return toAuthResultDto({
      accessToken,
      refreshToken: newRefreshToken,
      user,
      tenant: actingTenant,
      session: hydratedSession
    });
  }

  async logoutCurrentSession({ user, session, requestContext }) {
    if (!session) {
      throw new AuthenticationError(
        'Nenhuma sessao autenticada foi encontrada.',
        [],
        { code: 'SESSION_NOT_FOUND' }
      );
    }

    await sessionRepository.revokeById(session.id, user?.id || null);

    emitDomainEvent('auth.logged_out', {
      user,
      tenant: requestContext?.tenant || null,
      session: {
        ...session,
        revokedAt: new Date()
      },
      requestContext
    });
  }

  async listSessions({ user, tenantId, currentSessionPublicId }) {
    const sessions = await sessionRepository.listByUserId(
      user.id,
      tenantId || undefined
    );

    return sessions.map((session) => toSessionDto(session, currentSessionPublicId));
  }

  async revokeSession({ currentUser, currentSession, sessionPublicId, tenantId, requestContext }) {
    const targetSession = await sessionRepository.findByPublicId(sessionPublicId);

    if (!targetSession) {
      throw new NotFoundError(
        'Sessao nao encontrada.',
        [],
        { code: 'SESSION_NOT_FOUND' }
      );
    }

    if (tenantId && targetSession.tenantId && targetSession.tenantId !== tenantId) {
      throw new AuthorizationError(
        'A sessao nao pertence ao tenant atual.',
        [],
        { code: 'SESSION_TENANT_MISMATCH' }
      );
    }

    if (
      targetSession.userId !== currentUser.id
      && currentUser.role.slug !== 'super-admin'
    ) {
      throw new AuthorizationError(
        'Voce nao pode revogar a sessao informada.',
        [],
        { code: 'SESSION_REVOKE_FORBIDDEN' }
      );
    }

    await sessionRepository.revokeById(targetSession.id, currentUser.id);

    emitDomainEvent('auth.session_revoked', {
      user: currentUser,
      tenant: requestContext?.tenant || null,
      session: targetSession,
      requestContext,
      actorSessionId: currentSession?.id || null
    });
  }
}

module.exports = new AuthService();
