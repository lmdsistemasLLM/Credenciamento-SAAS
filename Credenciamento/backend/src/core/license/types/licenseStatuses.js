const LICENSE_STATUSES = Object.freeze({
  ACTIVE: 'active',
  GRACE: 'grace',
  BLOCKED: 'blocked',
  SUSPENDED: 'suspended',
  REVOKED: 'revoked',
  INACTIVE: 'inactive',
  EXPIRED: 'expired'
});

const ACCESS_ALLOWED_STATUSES = new Set([
  LICENSE_STATUSES.ACTIVE,
  LICENSE_STATUSES.GRACE
]);

const ACCESS_BLOCKED_STATUSES = new Set([
  LICENSE_STATUSES.BLOCKED,
  LICENSE_STATUSES.SUSPENDED,
  LICENSE_STATUSES.REVOKED,
  LICENSE_STATUSES.INACTIVE,
  LICENSE_STATUSES.EXPIRED
]);

const normalizeLicenseStatus = (status) => {
  if (!status) {
    return LICENSE_STATUSES.INACTIVE;
  }

  const normalized = String(status).trim().toLowerCase();

  return Object.values(LICENSE_STATUSES).includes(normalized)
    ? normalized
    : LICENSE_STATUSES.INACTIVE;
};

const isAllowedLicenseStatus = (status) => {
  return ACCESS_ALLOWED_STATUSES.has(normalizeLicenseStatus(status));
};

const isBlockedLicenseStatus = (status) => {
  return ACCESS_BLOCKED_STATUSES.has(normalizeLicenseStatus(status));
};

module.exports = {
  LICENSE_STATUSES,
  normalizeLicenseStatus,
  isAllowedLicenseStatus,
  isBlockedLicenseStatus
};
