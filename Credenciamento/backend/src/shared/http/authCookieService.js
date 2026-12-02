const {
  REFRESH_TOKEN_MAX_AGE_MS
} = require('../auth/tokenService');

const REFRESH_TOKEN_COOKIE_NAME = process.env.REFRESH_TOKEN_COOKIE_NAME || 'lmd_admin_refresh_token';

function parseCookieHeader(cookieHeader = '') {
  return String(cookieHeader || '')
    .split(';')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .reduce((accumulator, entry) => {
      const separatorIndex = entry.indexOf('=');

      if (separatorIndex <= 0) {
        return accumulator;
      }

      const key = entry.slice(0, separatorIndex).trim();
      const value = entry.slice(separatorIndex + 1).trim();

      if (!key) {
        return accumulator;
      }

      accumulator[key] = decodeURIComponent(value);
      return accumulator;
    }, {});
}

function isSecureRequest(req) {
  if (!req) {
    return false;
  }

  if (req.secure) {
    return true;
  }

  const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '').trim().toLowerCase();
  if (forwardedProto === 'https') {
    return true;
  }

  const secureOverride = String(process.env.REFRESH_COOKIE_SECURE || '').trim().toLowerCase();
  if (secureOverride === 'true') return true;
  if (secureOverride === 'false') return false;

  return false;
}

function buildRefreshTokenCookieOptions(req) {
  return {
    httpOnly: true,
    secure: isSecureRequest(req),
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: REFRESH_TOKEN_MAX_AGE_MS
  };
}

function setRefreshTokenCookie(res, req, refreshToken) {
  if (!res || !refreshToken) {
    return;
  }

  res.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, buildRefreshTokenCookieOptions(req));
}

function clearRefreshTokenCookie(res, req) {
  if (!res) {
    return;
  }

  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
    ...buildRefreshTokenCookieOptions(req),
    maxAge: undefined
  });
}

function readRefreshTokenFromRequest(req) {
  if (!req) {
    return '';
  }

  const cookies = parseCookieHeader(req.headers?.cookie || '');
  return cookies[REFRESH_TOKEN_COOKIE_NAME] || '';
}

module.exports = {
  REFRESH_TOKEN_COOKIE_NAME,
  buildRefreshTokenCookieOptions,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  readRefreshTokenFromRequest
};
