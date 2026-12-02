const TEMPORARY_ASSET_HOSTS = new Set([
  'via.placeholder.com',
  'placehold.co',
  'dummyimage.com',
  'dummyimage.net'
]);

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isTemporaryRemoteAssetUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }

  try {
    const parsedUrl = new URL(value.trim());
    return TEMPORARY_ASSET_HOSTS.has(parsedUrl.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function sanitizeAssetReference(value) {
  if (typeof value !== 'string') {
    return value ?? null;
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return null;
  }

  if (/^blob:/i.test(trimmedValue)) {
    return null;
  }

  if (isTemporaryRemoteAssetUrl(trimmedValue)) {
    return null;
  }

  return trimmedValue;
}

function sanitizePublicPageSettings(publicPage) {
  if (!isObject(publicPage)) {
    return publicPage ?? null;
  }

  return {
    ...publicPage,
    bannerUrl: sanitizeAssetReference(publicPage.bannerUrl),
    backgroundImageUrl: sanitizeAssetReference(publicPage.backgroundImageUrl),
    sponsors: isObject(publicPage.sponsors)
      ? {
          ...publicPage.sponsors,
          imageUrl: sanitizeAssetReference(publicPage.sponsors.imageUrl)
        }
      : publicPage.sponsors
  };
}

function sanitizePromotionalSettings(promotional) {
  if (!isObject(promotional)) {
    return promotional ?? null;
  }

  return {
    ...promotional,
    ads: Array.isArray(promotional.ads)
      ? promotional.ads.map((ad, index) => ({
          ...ad,
          sortOrder: Number.isFinite(ad?.sortOrder) ? ad.sortOrder : index,
          imageUrl: sanitizeAssetReference(ad?.imageUrl)
        }))
      : promotional.ads,
    sponsors: Array.isArray(promotional.sponsors)
      ? promotional.sponsors.map((sponsor, index) => ({
          ...sponsor,
          sortOrder: Number.isFinite(sponsor?.sortOrder) ? sponsor.sortOrder : index,
          logoUrl: sanitizeAssetReference(sponsor?.logoUrl)
        }))
      : promotional.sponsors
  };
}

function sanitizeAdminSettings(admin) {
  if (!isObject(admin)) return admin ?? null;
  return {
    ...admin,
    branding: isObject(admin.branding)
      ? { ...admin.branding, logoUrl: sanitizeAssetReference(admin.branding.logoUrl) }
      : admin.branding
  };
}

function sanitizeTenantSettingsPayload(payload = {}) {
  if (!isObject(payload)) {
    return payload;
  }

  const customSettings = isObject(payload.customSettings)
    ? {
        ...payload.customSettings,
        publicPage: sanitizePublicPageSettings(payload.customSettings.publicPage),
        promotional: sanitizePromotionalSettings(payload.customSettings.promotional),
        admin: sanitizeAdminSettings(payload.customSettings.admin)
      }
    : payload.customSettings;

  return {
    ...payload,
    logoUrl: sanitizeAssetReference(payload.logoUrl),
    faviconUrl: sanitizeAssetReference(payload.faviconUrl),
    customSettings
  };
}

function sanitizeTenantSettingsEntity(settings) {
  if (!settings) {
    return null;
  }

  return sanitizeTenantSettingsPayload(settings);
}

module.exports = {
  sanitizeAssetReference,
  sanitizeTenantSettingsPayload,
  sanitizeTenantSettingsEntity,
  isTemporaryRemoteAssetUrl
};
