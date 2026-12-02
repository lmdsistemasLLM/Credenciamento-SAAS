const { sanitizeTenantSettingsEntity } = require('../utils/tenantSettingsSanitizer');

const toTenantSettingsDto = (settings) => {
  if (!settings) {
    return null;
  }

  const sanitizedSettings = sanitizeTenantSettingsEntity(settings);

  return {
    id: sanitizedSettings.publicId,
    brandingSettings: sanitizedSettings.brandingSettings,
    logoUrl: sanitizedSettings.logoUrl,
    faviconUrl: sanitizedSettings.faviconUrl,
    footerText: sanitizedSettings.footerText,
    showWhiteLabel: sanitizedSettings.showWhiteLabel,
    senderEmail: sanitizedSettings.senderEmail,
    whatsapp: sanitizedSettings.whatsapp,
    socialLinks: sanitizedSettings.socialLinks,
    timezone: sanitizedSettings.timezone,
    locale: sanitizedSettings.locale,
    currency: sanitizedSettings.currency,
    dateFormat: sanitizedSettings.dateFormat,
    timeFormat: sanitizedSettings.timeFormat,
    nameFormat: sanitizedSettings.nameFormat,
    theme: sanitizedSettings.theme,
    customSettings: sanitizedSettings.customSettings,
    createdAt: sanitizedSettings.createdAt,
    updatedAt: sanitizedSettings.updatedAt
  };
};

const toTenantDto = (tenant) => {
  if (!tenant) {
    return null;
  }

  return {
    id: tenant.publicId,
    slug: tenant.slug,
    customDomain: tenant.customDomain,
    subdomain: tenant.subdomain,
    name: tenant.name,
    isActive: tenant.isActive,
    planCode: tenant.planCode,
    planStatus: tenant.planStatus,
    planExpiresAt: tenant.planExpiresAt,
    settings: toTenantSettingsDto(tenant.settings),
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt
  };
};

module.exports = {
  toTenantDto,
  toTenantSettingsDto
};
