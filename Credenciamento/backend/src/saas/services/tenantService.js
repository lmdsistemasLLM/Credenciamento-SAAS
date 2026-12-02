const auditService = require('./auditService');
const tenantSettingRepository = require('../repositories/tenantSettingRepository');
const tenantRepository = require('../repositories/tenantRepository');
const { ConflictError, BusinessRuleError } = require('../../shared/errors');
const { toTenantDto, toTenantSettingsDto } = require('../dtos/tenantDto');
const { sanitizeTenantSettingsPayload } = require('../utils/tenantSettingsSanitizer');

class TenantService {
  async getCurrentTenant({ tenant }) {
    return toTenantDto(tenant);
  }

  async updateSettings({ tenant, payload, actorUser, requestContext }) {
    const previousSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const sanitizedPayload = sanitizeTenantSettingsPayload(payload);

    const updatedSettings = await tenantSettingRepository.upsertByTenantId(
      tenant.id,
      sanitizedPayload,
      actorUser?.id || null
    );

    await auditService.log({
      action: 'TENANT_SETTINGS_UPDATED',
      entityName: 'tenant_settings',
      entityPublicId: updatedSettings.publicId,
      beforeData: previousSettings,
      afterData: updatedSettings,
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return {
      message: 'Configuracoes atualizadas com sucesso.',
      settings: toTenantSettingsDto(updatedSettings)
    };
  }

  async updateAdminBranding({ tenant, logoUrl, actorUser, requestContext }) {
    const previousSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const customSettings = previousSettings?.customSettings && typeof previousSettings.customSettings === 'object'
      ? previousSettings.customSettings
      : {};
    const admin = customSettings.admin && typeof customSettings.admin === 'object' ? customSettings.admin : {};
    const branding = admin.branding && typeof admin.branding === 'object' ? admin.branding : {};

    return this.updateSettings({
      tenant,
      payload: {
        customSettings: {
          ...customSettings,
          admin: {
            ...admin,
            branding: { ...branding, logoUrl: logoUrl || null }
          }
        }
      },
      actorUser,
      requestContext
    });
  }

  async updatePendingCustomDomain({ tenant, pendingCustomDomain, actorUser, requestContext }) {
    const previousSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const customSettings = previousSettings?.customSettings && typeof previousSettings.customSettings === 'object'
      ? previousSettings.customSettings
      : {};
    const admin = customSettings.admin && typeof customSettings.admin === 'object' ? customSettings.admin : {};
    const domain = admin.domain && typeof admin.domain === 'object' ? admin.domain : {};

    return this.updateSettings({
      tenant,
      payload: {
        customSettings: {
          ...customSettings,
          admin: {
            ...admin,
            domain: {
              ...domain,
              mode: pendingCustomDomain ? 'custom' : 'platform',
              pendingCustomDomain: pendingCustomDomain || null,
              status: pendingCustomDomain ? 'awaiting_infrastructure' : null
            }
          }
        }
      },
      actorUser,
      requestContext
    });
  }

  async updateSubdomain({ tenant, subdomain, actorUser, requestContext }) {
    const reserved = new Set(['admin', 'api', 'app', 'www', 'mail', 'smtp', 'static', 'assets', 'support']);
    if (reserved.has(subdomain)) {
      throw new BusinessRuleError('Este subdominio e reservado pela plataforma.');
    }
    const existing = await tenantRepository.findBySubdomain(subdomain);
    if (existing && existing.id !== tenant.id) {
      throw new ConflictError('Este subdominio ja esta sendo utilizado.');
    }
    const updated = await tenantRepository.updateSubdomain(tenant.id, subdomain, actorUser?.id);
    await auditService.log({
      action: 'TENANT_SUBDOMAIN_UPDATED', entityName: 'tenants', entityPublicId: tenant.publicId,
      beforeData: { subdomain: tenant.subdomain }, afterData: { subdomain }, tenantId: tenant.id,
      userId: actorUser?.id || null, sessionId: requestContext?.session?.internalId || null, requestContext
    });
    return toTenantDto(updated);
  }
}

module.exports = new TenantService();
