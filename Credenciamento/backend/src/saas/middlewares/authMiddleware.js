const {
  AuthenticationError,
  AuthorizationError
} = require('../../shared/errors');
const { verifyAccessToken } = require('../../shared/auth/tokenService');
const { extractPermissionCodes } = require('../dtos/authDto');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError(
        'Token de acesso nao informado.',
        [],
        { code: 'ACCESS_TOKEN_MISSING' }
      );
    }

    const token = authHeader.split(' ')[1];
    let decoded;

    try {
      decoded = verifyAccessToken(token);
    } catch (error) {
      if (error?.name === 'TokenExpiredError') {
        throw new AuthenticationError(
          'Sua sessao expirou. Faca login novamente.',
          [],
          { code: 'TOKEN_EXPIRED' }
        );
      }

      if (error?.name === 'JsonWebTokenError' || error?.name === 'NotBeforeError') {
        throw new AuthenticationError(
          'Token de acesso invalido.',
          [],
          { code: 'INVALID_ACCESS_TOKEN' }
        );
      }

      throw error;
    }

    const user = await userRepository.findByPublicId(decoded.sub);

    if (!user || !user.isActive || user.deletedAt) {
      throw new AuthenticationError(
        'O usuario do token nao esta mais ativo.',
        [],
        { code: 'ACCESS_TOKEN_USER_INACTIVE' }
      );
    }

    const session = await sessionRepository.findByPublicId(decoded.sid);

    if (!session) {
      throw new AuthenticationError(
        'Sessao autenticada nao encontrada.',
        [],
        { code: 'SESSION_NOT_FOUND' }
      );
    }

    if (session.userId !== user.id) {
      throw new AuthenticationError(
        'Token e sessao nao pertencem ao mesmo usuario.',
        [],
        { code: 'SESSION_USER_MISMATCH' }
      );
    }

    if (session.revokedAt) {
      throw new AuthenticationError(
        'A sessao autenticada foi revogada.',
        [],
        { code: 'SESSION_REVOKED' }
      );
    }

    if (session.expiresAt <= new Date()) {
      throw new AuthenticationError(
        'A sessao autenticada expirou.',
        [],
        { code: 'SESSION_EXPIRED' }
      );
    }

    if (
      decoded.tid
      && session.tenant?.publicId
      && decoded.tid !== session.tenant.publicId
    ) {
      throw new AuthenticationError(
        'O token nao corresponde ao tenant da sessao.',
        [],
        { code: 'SESSION_TENANT_MISMATCH' }
      );
    }

    user.permissionCodes = extractPermissionCodes(user);

    req.auth = decoded;
    req.user = user;
    req.session = session;

    if (req.context) {
      req.context.user = {
        internalId: user.id,
        publicId: user.publicId,
        email: user.email
      };
      req.context.session = {
        internalId: session.id,
        publicId: session.publicId,
        tenantId: session.tenantId
      };
    }

    next();
  } catch (error) {
    next(error);
  }
};

const authorize = (requiredPermissions = []) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        throw new AuthenticationError(
          'Usuario nao autenticado.',
          [],
          { code: 'AUTHENTICATION_REQUIRED' }
        );
      }

      if (!requiredPermissions.length) {
        return next();
      }

      if (req.user.role?.slug === 'super-admin') {
        return next();
      }

      const grantedPermissions = new Set(req.user.permissionCodes || []);
      const missingPermissions = requiredPermissions.filter((permission) => {
        return !grantedPermissions.has(permission);
      });

      if (missingPermissions.length) {
        throw new AuthorizationError(
          'Permissoes insuficientes para esta acao.',
          missingPermissions.map((permission) => ({ permission })),
          { code: 'MISSING_PERMISSIONS' }
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

module.exports = {
  authenticate,
  authorize
};
