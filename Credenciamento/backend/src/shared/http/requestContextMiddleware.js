const crypto = require('crypto');
const { UAParser } = require('ua-parser-js');

const extractIp = (req) => {
  const cloudflareClientIp = req.headers['cf-connecting-ip'];
  if (typeof cloudflareClientIp === 'string' && cloudflareClientIp.trim()) {
    return cloudflareClientIp.trim();
  }

  const forwardedFor = req.headers['x-forwarded-for'];

  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim();
  }

  return req.ip || req.socket?.remoteAddress || null;
};

const buildBrowserLabel = (browser) => {
  return [browser.name, browser.version].filter(Boolean).join(' ').trim() || null;
};

const buildOperatingSystemLabel = (os) => {
  return [os.name, os.version].filter(Boolean).join(' ').trim() || null;
};

const requestContextMiddleware = (req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  const startedAt = process.hrtime.bigint();
  const userAgent = req.headers['user-agent'] || '';
  const parser = new UAParser(userAgent);
  const browser = buildBrowserLabel(parser.getBrowser());
  const operatingSystem = buildOperatingSystemLabel(parser.getOS());
  const device = parser.getDevice().model
    || parser.getDevice().type
    || 'desktop';

  req.context = {
    requestId,
    ip: extractIp(req),
    userAgent,
    browser,
    operatingSystem,
    device,
    endpoint: req.originalUrl,
    httpMethod: req.method,
    tenant: null,
    session: null,
    user: null,
    getDurationMs: () => {
      return Number((process.hrtime.bigint() - startedAt) / 1000000n);
    }
  };

  res.setHeader('x-request-id', requestId);

  res.on('finish', () => {
    req.context.statusCode = res.statusCode;
    req.context.durationMs = req.context.getDurationMs();
  });

  next();
};

module.exports = requestContextMiddleware;
