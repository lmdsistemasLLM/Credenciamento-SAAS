const LICENSE_EVENT_TYPES = Object.freeze({
  ACTIVATED: 'LicenseActivated',
  VALIDATED: 'LicenseValidated',
  EXPIRED: 'LicenseExpired',
  BLOCKED: 'LicenseBlocked',
  GRACE_STARTED: 'LicenseGraceStarted',
  GRACE_ENDED: 'LicenseGraceEnded',
  REVOKED: 'LicenseRevoked',
  OFFLINE_MODE: 'LicenseOfflineMode',
  ONLINE_RESTORED: 'LicenseOnlineRestored',
  COMMUNICATION_ERROR: 'LicenseCommunicationError',
  CLOCK_TAMPERED: 'LicenseClockTampered',
  CONFIGURATION_UPDATED: 'LicenseConfigurationUpdated',
  CACHE_CLEARED: 'LicenseCacheCleared'
});

module.exports = {
  LICENSE_EVENT_TYPES
};
