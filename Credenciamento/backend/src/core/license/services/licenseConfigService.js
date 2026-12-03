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

const crypto = require('crypto');

const MAX_OFFLINE_HOURS = 72;
const DEFAULT_REVALIDATE_MINUTES = 60;
const MIN_REVALIDATE_MINUTES = 5;

const envText = (env, name) => {
  const value = env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

// PEM pode vir em uma linha so, com "\n" literal (como o painel do License Control copia).
const normalizePem = (value) => {
  if (!value) return null;
  return String(value).replace(/\\n/g, '\n').trim();
};

// Junta a configuracao do banco (license_config, formato antigo) com as variaveis do .env.
// As variaveis do .env tem prioridade. Sem LICENSE_KEY em nenhum dos dois, devolve null.
const buildEffectiveConfig = (dbConfig, env = process.env) => {
  const licenseKey = envText(env, 'LICENSE_KEY') || dbConfig?.licenseKey || null;

  if (!licenseKey) {
    return null;
  }

  const revalidateMinutes = Number(envText(env, 'LICENSE_REVALIDATE_MINUTES')) || DEFAULT_REVALIDATE_MINUTES;
  const dbOfflineHours = Number(dbConfig?.licenseOfflineMaxHours) || MAX_OFFLINE_HOURS;

  return {
    ...(dbConfig || {}),
    licenseApiUrl: envText(env, 'LICENSE_API_URL') || dbConfig?.licenseApiUrl || 'https://lmdsistemasdev.qzz.io/api',
    licenseKey,
    licenseApiKey: envText(env, 'LICENSE_API_KEY'),
    licenseCnpj: envText(env, 'LICENSE_CNPJ') || dbConfig?.licenseCnpj || null,
    licenseProjectSlug: envText(env, 'PROJECT_SLUG') || dbConfig?.licenseProjectSlug || null,
    licensePublicKey: normalizePem(envText(env, 'LICENSE_PUBLIC_KEY')),
    licenseCacheEncryptionKey: envText(env, 'LICENSE_CACHE_ENCRYPTION_KEY')
      || dbConfig?.licenseCacheEncryptionKey
      || crypto.createHash('sha256').update(`credenciamento-license-cache:${licenseKey}`).digest('hex'),
    licenseOfflineMaxHours: Math.min(dbOfflineHours, MAX_OFFLINE_HOURS),
    licenseRevalidateMinutes: Math.max(revalidateMinutes, MIN_REVALIDATE_MINUTES),
    environment: dbConfig?.environment || envText(env, 'AMBIENTE') || 'producao',
    configSource: envText(env, 'LICENSE_KEY') ? 'env' : 'database'
  };
};

class LicenseConfigService {
  async getCurrentConfig() {
    return buildEffectiveConfig(await licenseConfigRepository.findCurrent());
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
module.exports.buildEffectiveConfig = buildEffectiveConfig;
