const { ValidationError } = require('../../../shared/errors');
const { LICENSE_EVENT_TYPES } = require('../types/licenseEventTypes');
const licenseConfigRepository = require('../repositories/licenseConfigRepository');
const licenseLogService = require('./licenseLogService');
const { emitLicenseEvent } = require('../events/licenseEvents');

const REQUIRED_LICENSE_CONFIG_FIELDS = [
  'licenseApiUrl',
  'licenseKey',
  'licenseCnpj',
  'licenseProjectSlug',
  'licenseCacheEncryptionKey',
  'environment'
];

const buildMissingFieldDetails = (payload) => {
  return REQUIRED_LICENSE_CONFIG_FIELDS
    .filter((field) => !payload[field])
    .map((field) => ({
      field,
      message: `O campo ${field} e obrigatorio para configurar o licenciamento.`,
      code: 'required'
    }));
};

class LicenseConfigService {
  async getCurrentConfig() {
    return licenseConfigRepository.findCurrent();
  }

  async updateConfig(input, options = {}) {
    const currentConfig = await this.getCurrentConfig();
    const payload = {
      ...(currentConfig || {}),
      ...input
    };
    const missingFields = buildMissingFieldDetails(payload);

    if (missingFields.length) {
      throw new ValidationError(
        'A configuracao da licenca esta incompleta.',
        missingFields,
        { code: 'LICENSE_CONFIG_INCOMPLETE' }
      );
    }

    const persistedConfig = await licenseConfigRepository.upsertCurrent({
      licenseApiUrl: payload.licenseApiUrl,
      licenseKey: payload.licenseKey,
      licenseCnpj: payload.licenseCnpj,
      licenseProjectSlug: payload.licenseProjectSlug,
      licenseCacheEncryptionKey: payload.licenseCacheEncryptionKey,
      licenseOfflineMaxHours: payload.licenseOfflineMaxHours,
      environment: payload.environment
    });

    await licenseLogService.record(LICENSE_EVENT_TYPES.CONFIGURATION_UPDATED, {
      status: null,
      source: 'config',
      message: 'Configuracao de licenciamento atualizada localmente.',
      details: {
        licenseProjectSlug: persistedConfig.licenseProjectSlug,
        environment: persistedConfig.environment
      },
      requestId: options.requestContext?.requestId || null
    });

    emitLicenseEvent(LICENSE_EVENT_TYPES.CONFIGURATION_UPDATED, {
      config: persistedConfig,
      requestContext: options.requestContext || null
    });

    return persistedConfig;
  }
}

module.exports = new LicenseConfigService();
