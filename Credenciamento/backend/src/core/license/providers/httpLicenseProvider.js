const LicenseProvider = require('../interfaces/licenseProvider');
const {
  LICENSE_REMOTE_TIMEOUT_MS
} = require('../types/licenseConstants');
const {
  normalizeLicenseStatus
} = require('../types/licenseStatuses');

// Cliente HTTP do License Control (Parte B da integracao):
//   POST {api}/licenses/activate       { licenseKey, cnpj, projectSlug }
//   POST {api}/licenses/verify-token   { token, projectSlug, cnpj }   (sempre 200, decide por "valid")
//   GET  {api}/licenses/public-key     { alg, kid, publicKey, jwk }
//   POST {api}/licenses/:id/usage      { requestCount, dataUsedMB, activeUsers }

const parseOptionalDate = (value) => {
  if (!value) {
    return null;
  }

  const parsedDate = new Date(value);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const parseOptionalNumber = (value) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsedNumber = Number(value);
  return Number.isNaN(parsedNumber) ? null : parsedNumber;
};

const pickFirstDefined = (...values) => {
  return values.find((value) => value !== undefined && value !== null && value !== '');
};

const onlyDigits = (value) => String(value || '').replace(/\D/g, '');

// Erros de verify-token que pedem uma nova ativacao antes de bloquear.
const TOKEN_PROBLEM_PATTERN = /token|jwt|expir|assinatura|signature|malformed/i;

class HttpLicenseProvider extends LicenseProvider {
  buildBaseUrl(apiUrl) {
    const normalized = String(apiUrl || '').trim().replace(/\/+$/, '');

    if (!normalized) {
      return '';
    }

    return normalized.endsWith('/api')
      ? normalized
      : `${normalized}/api`;
  }

  // Status de uma ativacao bem-sucedida: se ja passou do vencimento, esta em carencia.
  deriveActivationStatus(payload, now = new Date()) {
    const explicit = pickFirstDefined(payload.status, payload.license?.status);

    if (explicit && normalizeLicenseStatus(explicit) !== 'inactive') {
      return normalizeLicenseStatus(explicit);
    }

    const expiresAt = parseOptionalDate(pickFirstDefined(payload.expiresAt, payload.license?.expiresAt));
    return expiresAt && now > expiresAt ? 'grace' : 'active';
  }

  normalizeLicensePayload(payload, { status, token }) {
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const source = { ...data, ...payload };
    const license = source.license && typeof source.license === 'object' ? source.license : {};

    return {
      status,
      token: token || null,
      expiresAt: parseOptionalDate(pickFirstDefined(source.expiresAt, source.expires_at, license.expiresAt)),
      effectiveBlockAt: parseOptionalDate(pickFirstDefined(source.effectiveBlockAt, source.effective_block_at, license.effectiveBlockAt)),
      graceDays: parseOptionalNumber(pickFirstDefined(source.graceDays, source.grace_days, license.graceDays)),
      licenseId: pickFirstDefined(license._id, license.id, source.licenseId) || null,
      group: source.group || null,
      rawResponse: payload
    };
  }

  parseResponseBody(responseText) {
    if (!responseText) {
      return {};
    }

    try {
      return JSON.parse(responseText);
    } catch (error) {
      return {
        message: responseText
      };
    }
  }

  async request(config, endpointPath, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), LICENSE_REMOTE_TIMEOUT_MS);
    const baseUrl = this.buildBaseUrl(config.licenseApiUrl);
    const url = `${baseUrl}${endpointPath}`;
    const headers = {
      'content-type': 'application/json'
    };

    if (config.licenseApiKey) {
      headers['x-api-key'] = config.licenseApiKey;
    }

    try {
      const response = await fetch(url, {
        method: options.method || 'POST',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal
      });

      const responseText = await response.text();
      const parsedBody = this.parseResponseBody(responseText);

      if (!response.ok || parsedBody.status === 'error' || parsedBody.success === false) {
        const message = parsedBody.message
          || parsedBody.error
          || `Falha na comunicacao com o License Control (${response.status}).`;
        const error = new Error(message);
        error.responseStatus = response.ok ? 400 : response.status;
        error.responseBody = parsedBody;
        error.licenseEndpoint = endpointPath;
        error.licenseMethod = options.method || 'POST';
        throw error;
      }

      return parsedBody;
    } finally {
      clearTimeout(timeout);
    }
  }

  async activate(config) {
    const response = await this.request(config, '/licenses/activate', {
      method: 'POST',
      body: {
        licenseKey: config.licenseKey,
        cnpj: onlyDigits(config.licenseCnpj),
        projectSlug: config.licenseProjectSlug
      }
    });
    const payload = response.data && !response.token ? { ...response, ...response.data } : response;

    return {
      valid: true,
      ...this.normalizeLicensePayload(payload, {
        status: this.deriveActivationStatus(payload),
        token: pickFirstDefined(payload.token, payload.accessToken)
      })
    };
  }

  async verify(config, context = {}) {
    const token = context.currentLicenseData?.token || context.token || null;
    const response = await this.request(config, '/licenses/verify-token', {
      method: 'POST',
      body: {
        token,
        projectSlug: config.licenseProjectSlug,
        cnpj: onlyDigits(config.licenseCnpj)
      }
    });

    const status = normalizeLicenseStatus(response.status);
    const valid = response.valid === true && (status === 'active' || status === 'grace');

    if (!valid) {
      const reason = String(response.error || response.message || 'Licenca invalida.');
      return {
        valid: false,
        tokenProblem: response.valid === false && TOKEN_PROBLEM_PATTERN.test(reason),
        error: reason,
        ...this.normalizeLicensePayload(response, { status: 'blocked', token })
      };
    }

    return {
      valid: true,
      ...this.normalizeLicensePayload(response, { status, token })
    };
  }

  async refresh(config, context = {}) {
    return this.verify(config, context);
  }

  async fetchPublicKey(config) {
    const response = await this.request(config, '/licenses/public-key', { method: 'GET' });
    const data = response.data && typeof response.data === 'object' ? { ...response, ...response.data } : response;

    if (!data.publicKey) {
      throw new Error('O License Control nao devolveu a chave publica.');
    }

    return { alg: data.alg || 'RS256', kid: data.kid || null, publicKey: data.publicKey };
  }

  async recordUsage(config, licenseId, usage = {}) {
    if (!licenseId) {
      return null;
    }

    return this.request(config, `/licenses/${encodeURIComponent(licenseId)}/usage`, {
      method: 'POST',
      body: usage
    });
  }
}

module.exports = new HttpLicenseProvider();
module.exports.HttpLicenseProvider = HttpLicenseProvider;
