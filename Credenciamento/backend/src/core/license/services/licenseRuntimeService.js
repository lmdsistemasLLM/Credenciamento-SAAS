const { LICENSE_STATUSES } = require('../types/licenseStatuses');

const buildInitialState = () => ({
  initialized: false,
  bootstrapping: false,
  currentStatus: LICENSE_STATUSES.INACTIVE,
  isAllowed: false,
  offlineMode: false,
  source: 'startup',
  checkedAt: null,
  nextValidationAt: null,
  blockReason: 'LICENSE_NOT_INITIALIZED',
  lastError: null,
  requiresOnlineValidation: false,
  clockTampered: false,
  config: null,
  licenseData: null
});

class LicenseRuntimeService {
  constructor() {
    this.state = buildInitialState();
    this.initializationPromise = null;
    this.validationPromise = null;
    this.revalidationTimer = null;
  }

  getState() {
    return this.state;
  }

  replaceState(nextState) {
    this.state = {
      ...buildInitialState(),
      ...nextState
    };

    return this.state;
  }

  mergeState(partialState) {
    this.state = {
      ...this.state,
      ...partialState
    };

    return this.state;
  }

  async runInitialization(task) {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = (async () => {
      this.mergeState({
        initialized: false,
        bootstrapping: true
      });

      try {
        return await task();
      } finally {
        this.mergeState({
          initialized: true,
          bootstrapping: false
        });
        this.initializationPromise = null;
      }
    })();

    return this.initializationPromise;
  }

  async runValidation(task) {
    if (this.validationPromise) {
      return this.validationPromise;
    }

    this.validationPromise = (async () => {
      try {
        return await task();
      } finally {
        this.validationPromise = null;
      }
    })();

    return this.validationPromise;
  }

  scheduleRevalidation(task, intervalMs) {
    this.clearRevalidation();

    this.revalidationTimer = setInterval(() => {
      task().catch((error) => {
        console.error('[LicenseRevalidationError]', error.message);
      });
    }, intervalMs);

    if (typeof this.revalidationTimer.unref === 'function') {
      this.revalidationTimer.unref();
    }
  }

  clearRevalidation() {
    if (this.revalidationTimer) {
      clearInterval(this.revalidationTimer);
      this.revalidationTimer = null;
    }
  }
}

module.exports = new LicenseRuntimeService();
