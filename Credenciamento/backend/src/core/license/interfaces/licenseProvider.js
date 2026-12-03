class LicenseProvider {
  async activate(config, context = {}) {
    throw new Error(`Method not implemented: ${config?.licenseProjectSlug} activate`);
  }

  async verify(config, context = {}) {
    throw new Error(`Method not implemented: ${config?.licenseProjectSlug} verify`);
  }

  async refresh(config, context = {}) {
    throw new Error(`Method not implemented: ${config?.licenseProjectSlug} refresh`);
  }

  async fetchPublicKey(config) {
    throw new Error(`Method not implemented: ${config?.licenseProjectSlug} fetchPublicKey`);
  }
}

module.exports = LicenseProvider;
