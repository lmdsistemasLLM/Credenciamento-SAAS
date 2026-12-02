const packageJson = require('../../../../package.json');

const maskSecret = (value, visibleSuffix = 4) => {
  if (!value) {
    return null;
  }

  const normalized = String(value);

  if (normalized.length <= visibleSuffix) {
    return '*'.repeat(normalized.length);
  }

  return `${'*'.repeat(Math.max(normalized.length - visibleSuffix, 4))}${normalized.slice(-visibleSuffix)}`;
};

const toLicenseConfigDto = (config, options = {}) => {
  if (!config) {
    return null;
  }

  const { revealSensitive = false } = options;

  return {
    id: config.publicId,
    licenseApiUrl: config.licenseApiUrl,
    licenseKey: revealSensitive ? config.licenseKey : maskSecret(config.licenseKey),
    licenseCnpj: revealSensitive ? config.licenseCnpj : maskSecret(config.licenseCnpj),
    licenseProjectSlug: config.licenseProjectSlug,
    licenseCacheEncryptionKey: maskSecret(config.licenseCacheEncryptionKey),
    licenseOfflineMaxHours: config.licenseOfflineMaxHours,
    environment: config.environment,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt
  };
};

const toLicenseDataDto = (data, options = {}) => {
  if (!data) {
    return null;
  }

  const { revealSensitive = false } = options;

  return {
    id: data.publicId,
    licenseKey: revealSensitive ? data.licenseKey : maskSecret(data.licenseKey),
    status: data.status,
    token: revealSensitive ? data.token : maskSecret(data.token),
    expiresAt: data.expiresAt,
    effectiveBlockAt: data.effectiveBlockAt,
    graceDays: data.graceDays,
    lastOnlineValidation: data.lastOnlineValidation,
    lastKnownStatus: data.lastKnownStatus,
    offlineUntil: data.offlineUntil,
    lastLocalCheckAt: data.lastLocalCheckAt,
    clockTamperedAt: data.clockTamperedAt,
    rawResponse: revealSensitive ? data.rawResponse : null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt
  };
};

const toLicenseStatusDto = (runtimeState, options = {}) => {
  const {
    revealSensitive = false
  } = options;

  return {
    initialized: Boolean(runtimeState?.initialized),
    bootstrapping: Boolean(runtimeState?.bootstrapping),
    status: runtimeState?.currentStatus || null,
    isAllowed: Boolean(runtimeState?.isAllowed),
    offlineMode: Boolean(runtimeState?.offlineMode),
    source: runtimeState?.source || null,
    checkedAt: runtimeState?.checkedAt || null,
    nextValidationAt: runtimeState?.nextValidationAt || null,
    blockReason: runtimeState?.blockReason || null,
    lastError: runtimeState?.lastError || null,
    requiresOnlineValidation: Boolean(runtimeState?.requiresOnlineValidation),
    clockTampered: Boolean(runtimeState?.clockTampered),
    version: packageJson.version,
    config: toLicenseConfigDto(runtimeState?.config || null, { revealSensitive }),
    data: toLicenseDataDto(runtimeState?.licenseData || null, { revealSensitive })
  };
};

const toLicenseLogDto = (log) => {
  if (!log) {
    return null;
  }

  return {
    id: log.publicId,
    eventType: log.eventType,
    status: log.status,
    source: log.source,
    message: log.message,
    details: log.details,
    requestId: log.requestId,
    createdAt: log.createdAt
  };
};

module.exports = {
  maskSecret,
  toLicenseConfigDto,
  toLicenseDataDto,
  toLicenseStatusDto,
  toLicenseLogDto
};
