const {
  normalizeHost,
  isIpHost
} = require('../net/networkUtils');

function normalizeBaseUrl(rawValue) {
  const safeValue = String(rawValue || '').trim();

  if (!safeValue) {
    return '';
  }

  return safeValue.replace(/\/+$/, '');
}

function normalizeOrigin(rawValue) {
  const safeValue = String(rawValue || '').trim();

  if (!safeValue) {
    return '';
  }

  try {
    return new URL(safeValue).origin;
  } catch {
    return '';
  }
}

function resolveOriginFromReferer(referer) {
  const safeReferer = String(referer || '').trim();

  if (!safeReferer) {
    return '';
  }

  try {
    return new URL(safeReferer).origin;
  } catch {
    return '';
  }
}

function resolveRequestOrigin(req) {
  if (!req) {
    return '';
  }

  const explicitOrigin = normalizeOrigin(req.headers.origin);
  if (explicitOrigin) {
    return explicitOrigin;
  }

  const refererOrigin = resolveOriginFromReferer(req.headers.referer);
  if (refererOrigin) {
    return refererOrigin;
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const protocol = forwardedProto || req.protocol || 'http';
  const host = forwardedHost || req.get('host') || '';

  if (!host) {
    return '';
  }

  return `${protocol}://${host}`;
}

function resolvePublicBaseUrl(req, explicitBaseUrl = '') {
  const configuredBaseUrl = normalizeBaseUrl(explicitBaseUrl)
    || normalizeBaseUrl(process.env.PUBLIC_CHECKIN_BASE_URL)
    || normalizeBaseUrl(process.env.PUBLIC_APP_URL);

  if (configuredBaseUrl) {
    return configuredBaseUrl;
  }

  return normalizeBaseUrl(resolveRequestOrigin(req));
}

function isAllowedCorsOrigin(origin, allowedOriginPatterns = []) {
  if (!origin) {
    return true;
  }

  let parsedOrigin;

  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  const host = normalizeHost(parsedOrigin.hostname);

  if (!host) {
    return false;
  }

  if (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host.endsWith('.localhost')
  ) {
    return true;
  }

  if (isIpHost(host)) {
    return true;
  }

  return allowedOriginPatterns.some((pattern) => {
    const safePattern = String(pattern || '').trim().toLowerCase();

    if (!safePattern) {
      return false;
    }

    if (safePattern.includes('://')) {
      return origin.toLowerCase() === safePattern;
    }

    return host === safePattern;
  });
}

module.exports = {
  normalizeBaseUrl,
  resolveRequestOrigin,
  resolvePublicBaseUrl,
  isAllowedCorsOrigin
};
