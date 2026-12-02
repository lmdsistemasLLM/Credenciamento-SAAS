const {
  LICENSE_CLOCK_SKEW_TOLERANCE_MS
} = require('../types/licenseConstants');
const {
  LICENSE_STATUSES,
  isAllowedLicenseStatus,
  normalizeLicenseStatus
} = require('../types/licenseStatuses');

const parseDate = (value) => {
  if (!value) {
    return null;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const calculateOfflineUntil = ({ now, offlineMaxHours, expiresAt }) => {
  const baseDate = parseDate(now) || new Date();
  const configuredHours = Number(offlineMaxHours) > 0 ? Number(offlineMaxHours) : 72;
  const calculatedOfflineUntil = new Date(baseDate.getTime() + (configuredHours * 60 * 60 * 1000));
  const licenseExpiresAt = parseDate(expiresAt);

  if (licenseExpiresAt && licenseExpiresAt < calculatedOfflineUntil) {
    return licenseExpiresAt;
  }

  return calculatedOfflineUntil;
};

const detectClockTampering = ({
  now,
  lastLocalCheckAt,
  toleranceMs = LICENSE_CLOCK_SKEW_TOLERANCE_MS
}) => {
  const currentDate = parseDate(now);
  const lastCheckDate = parseDate(lastLocalCheckAt);

  if (!currentDate || !lastCheckDate) {
    return false;
  }

  return currentDate.getTime() + toleranceMs < lastCheckDate.getTime();
};

const getBlockedReasonForStatus = (status) => {
  switch (normalizeLicenseStatus(status)) {
    case LICENSE_STATUSES.BLOCKED:
      return 'LICENSE_BLOCKED';
    case LICENSE_STATUSES.SUSPENDED:
      return 'LICENSE_SUSPENDED';
    case LICENSE_STATUSES.REVOKED:
      return 'LICENSE_REVOKED';
    case LICENSE_STATUSES.EXPIRED:
      return 'LICENSE_EXPIRED';
    case LICENSE_STATUSES.INACTIVE:
    default:
      return 'LICENSE_INACTIVE';
  }
};

const evaluateLicenseAccess = ({
  now,
  status,
  effectiveBlockAt,
  offlineUntil,
  clockTamperedAt,
  requiresOnlineValidation,
  enforceOfflineDeadline = false
}) => {
  const currentDate = parseDate(now) || new Date();
  const normalizedStatus = normalizeLicenseStatus(status);
  const effectiveBlockDate = parseDate(effectiveBlockAt);
  const offlineUntilDate = parseDate(offlineUntil);
  const clockTamperedDate = parseDate(clockTamperedAt);

  if (clockTamperedDate || requiresOnlineValidation) {
    return {
      allowed: false,
      derivedStatus: LICENSE_STATUSES.BLOCKED,
      reasonCode: 'LICENSE_CLOCK_TAMPERED'
    };
  }

  if (effectiveBlockDate && currentDate >= effectiveBlockDate) {
    return {
      allowed: false,
      derivedStatus: LICENSE_STATUSES.BLOCKED,
      reasonCode: 'LICENSE_GRACE_ENDED'
    };
  }

  if (enforceOfflineDeadline && offlineUntilDate && currentDate > offlineUntilDate) {
    return {
      allowed: false,
      derivedStatus: LICENSE_STATUSES.EXPIRED,
      reasonCode: 'LICENSE_OFFLINE_WINDOW_EXPIRED'
    };
  }

  if (isAllowedLicenseStatus(normalizedStatus)) {
    return {
      allowed: true,
      derivedStatus: normalizedStatus,
      reasonCode: null
    };
  }

  return {
    allowed: false,
    derivedStatus: normalizedStatus,
    reasonCode: getBlockedReasonForStatus(normalizedStatus)
  };
};

module.exports = {
  parseDate,
  calculateOfflineUntil,
  detectClockTampering,
  evaluateLicenseAccess,
  getBlockedReasonForStatus
};
