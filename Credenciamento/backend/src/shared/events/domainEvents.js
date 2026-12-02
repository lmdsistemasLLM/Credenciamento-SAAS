const { EventEmitter } = require('events');

const domainEvents = new EventEmitter();
domainEvents.setMaxListeners(50);

const emitDomainEvent = (eventName, payload) => {
  setImmediate(() => {
    domainEvents.emit(eventName, payload);
  });
};

module.exports = {
  domainEvents,
  emitDomainEvent
};
