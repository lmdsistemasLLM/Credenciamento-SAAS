const {
  AuthorizationError,
  NotFoundError
} = require('../../shared/errors');
const tenantRepository = require('../repositories/tenantRepository');
const { getTenantLicenseBlock } = require('../../core/license/tenantSync/tenantLicensePolicy');
const eventRepository = require('../repositories/eventRepository');
const {
  isIpHost,
  isLocalHost,
  normalizeHost
} = require('../../shared/net/networkUtils');

const extractSubdomain = (host) => {
  if (!host || isLocalHost(host) || isIpHost(host)) {
    return null;
  }

  if (host.endsWith('.localhost')) {
    const prefix = host.replace(/\.localhost$/, '');
    return prefix.includes('.') ? prefix.split('.')[0] : prefix;
  }

  const parts = host.split('.');

  if (parts.length < 3) {
    return null;
  }

  return parts[0];
};

const extractSlug = (req) => {
  const slugCandidate = req.params?.tenantSlug
    || req.query?.tenant
    || req.headers['x-tenant-slug'];

  if (typeof slugCandidate !== 'string' || !slugCandidate.trim()) {
    return null;
  }

  return slugCandidate.trim().toLowerCase();
};

const extractEventPublicToken = (req) => {
  const configPathMatch = String(req.path || '').match(/^\/config\/([^/]+)$/);
  const candidate = req.params?.eventId
    || req.query?.event
    || req.body?.eventId
    || configPathMatch?.[1];

  return typeof candidate === 'string' && candidate.trim()
    ? candidate.trim()
    : null;
};

class TenantContextService {
  async resolveTenantForRequest(req, options = {}) {
    const {
      required = true
    } = options;

    if (req.tenant) {
      return req.tenant;
    }

    const host = normalizeHost(req.hostname || req.headers.host);
    const subdomain = extractSubdomain(host);
    const slug = extractSlug(req);
    let tenant = null;

    if (host && !isLocalHost(host) && !isIpHost(host)) {
      tenant = await tenantRepository.findByCustomDomain(host);
    }

    if (!tenant && subdomain) {
      tenant = await tenantRepository.findBySubdomain(subdomain);
    }

    if (!tenant && slug) {
      tenant = await tenantRepository.findBySlug(slug);
    }

    if (!tenant && req.session?.tenantId) {
      tenant = await tenantRepository.findById(req.session.tenantId);
    }

    if (!tenant && req.user?.tenantId) {
      tenant = await tenantRepository.findById(req.user.tenantId);
    }

    if (!tenant) {
      const eventPublicToken = extractEventPublicToken(req);
      if (eventPublicToken) {
        tenant = await eventRepository.findTenantByPublicId(eventPublicToken);
      }
    }

    if (!tenant) {
      if (!required) {
        return null;
      }

      throw new NotFoundError(
        'Nao foi possivel identificar o tenant da requisicao.',
        [],
        { code: 'TENANT_NOT_IDENTIFIED' }
      );
    }

    if (tenant.deletedAt || !tenant.isActive) {
      throw new AuthorizationError(
        'O tenant identificado esta inativo.',
        [],
        { code: 'TENANT_INACTIVE' }
      );
    }

    const licenseBlock = getTenantLicenseBlock(tenant);

    if (licenseBlock) {
      throw new AuthorizationError(
        licenseBlock.message,
        [],
        { code: licenseBlock.code }
      );
    }

    if (tenant.planStatus && tenant.planStatus !== 'active') {
      throw new AuthorizationError(
        'O plano do tenant nao permite acesso neste momento.',
        [],
        { code: 'TENANT_PLAN_UNAVAILABLE' }
      );
    }

    if (tenant.planExpiresAt && tenant.planExpiresAt < new Date()) {
      throw new AuthorizationError(
        'O plano do tenant expirou.',
        [],
        { code: 'TENANT_PLAN_EXPIRED' }
      );
    }

    if (
      req.user?.tenantId
      && req.user.role?.slug !== 'super-admin'
      && req.user.tenantId !== tenant.id
    ) {
      throw new AuthorizationError(
        'O usuario autenticado nao pertence a este tenant.',
        [],
        { code: 'TENANT_SCOPE_VIOLATION' }
      );
    }

    req.tenant = tenant;
    req.tenantId = tenant.id;
    req.tenantSlug = tenant.slug;

    if (req.context) {
      req.context.tenant = {
        internalId: tenant.id,
        publicId: tenant.publicId,
        slug: tenant.slug
      };
    }

    return tenant;
  }
}

module.exports = new TenantContextService();
