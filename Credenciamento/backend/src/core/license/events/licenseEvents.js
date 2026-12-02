const { emitDomainEvent } = require('../../../shared/events/domainEvents');

const emitLicenseEvent = (eventType, payload = {}) => {
  emitDomainEvent(eventType, payload);
};

module.exports = {
  emitLicenseEvent
};
