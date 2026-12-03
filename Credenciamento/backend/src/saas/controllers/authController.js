const { sendSuccess } = require('../../shared/http/apiResponse');
const {
  clearRefreshTokenCookie,
  readRefreshTokenFromRequest,
  setRefreshTokenCookie
} = require('../../shared/http/authCookieService');
const authService = require('../services/authService');

function omitRefreshToken(result) {
  if (!result) {
    return result;
  }

  const { refreshToken, ...safeResult } = result;
  return safeResult;
}

exports.login = async (req, res) => {
  const result = await authService.login({
    email: req.validatedBody.email,
    senha: req.validatedBody.senha,
    tenant: req.tenant || null,
    tenantSlug: req.validatedBody.tenantSlug || null,
    requestContext: req.context
  });
  setRefreshTokenCookie(res, req, result.refreshToken);

  return sendSuccess(res, {
    data: omitRefreshToken(result),
    message: 'Login realizado com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.refresh = async (req, res) => {
  const result = await authService.refreshSession({
    refreshToken: req.validatedBody.refreshToken || readRefreshTokenFromRequest(req),
    tenant: req.tenant || null,
    requestContext: req.context
  });
  setRefreshTokenCookie(res, req, result.refreshToken);

  return sendSuccess(res, {
    data: omitRefreshToken(result),
    message: 'Sessao renovada com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.logout = async (req, res) => {
  await authService.logoutCurrentSession({
    user: req.user,
    session: req.session,
    requestContext: req.context
  });
  clearRefreshTokenCookie(res, req);

  return sendSuccess(res, {
    data: null,
    message: 'Sessao encerrada com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.listSessions = async (req, res) => {
  const sessions = await authService.listSessions({
    user: req.user,
    tenantId: req.tenantId || null,
    currentSessionPublicId: req.session?.publicId || null
  });

  return sendSuccess(res, {
    data: sessions,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.revokeSession = async (req, res) => {
  await authService.revokeSession({
    currentUser: req.user,
    currentSession: req.session,
    sessionPublicId: req.validatedParams.sessionPublicId,
    tenantId: req.tenantId || null,
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: null,
    message: 'Sessao revogada com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};
