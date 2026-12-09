const LicenseProvider = require('../interfaces/licenseProvider');
const { normalizarDocumento } = require('../../../shared/documents/documento');
const {
  LICENSE_REMOTE_TIMEOUT_MS
} = require('../types/licenseConstants');
const {
  normalizeLicenseStatus
} = require('../types/licenseStatuses');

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

  buildPayload(config, context = {}) {
    const currentToken = context.currentLicenseData?.token || context.token || null;

    return {
      licenseKey: config.licenseKey,
      // O campo continua se chamando `cnpj`, mas pode levar CPF ou CNPJ alfanumerico.
      cnpj: normalizarDocumento(config.licenseCnpj),
      projectSlug: config.licenseProjectSlug,
      environment: config.environment,
      ...(currentToken ? { token: currentToken } : {}),
      ...(context.payload || {})
    };
  }

  normalizeResponse(rawResponse, fallback = {}) {
    const payload = {
      ...(rawResponse && typeof rawResponse === 'object' ? rawResponse : {}),
      ...(rawResponse?.data && typeof rawResponse.data === 'object'
        ? rawResponse.data
        : {})
    };

    return {
      status: normalizeLicenseStatus(
        pickFirstDefined(
          payload.status,
          payload.license_status,
          fallback.status
        )
      ),
      token: pickFirstDefined(
        payload.token,
        payload.accessToken,
        payload.access_token,
        fallback.token
      ) || null,
      expiresAt: parseOptionalDate(
        pickFirstDefined(
          payload.expiresAt,
          payload.expires_at,
          fallback.expiresAt
        )
      ),
      effectiveBlockAt: parseOptionalDate(
        pickFirstDefined(
          payload.effectiveBlockAt,
          payload.effective_block_at,
          fallback.effectiveBlockAt
        )
      ),
      graceDays: parseOptionalNumber(
        pickFirstDefined(
          payload.graceDays,
          payload.grace_days,
          fallback.graceDays
        )
      ),
      rawResponse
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

    if (options.authorizationToken) {
      headers.authorization = `Bearer ${options.authorizationToken}`;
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

      if (!response.ok || parsedBody.success === false) {
        const message = parsedBody.message
          || `Falha na comunicacao com a plataforma central (${response.status}).`;
        const error = new Error(message);
        error.responseStatus = response.status;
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

  async activate(config, context = {}) {
    const response = await this.request(config, '/licenses/activate', {
      method: 'POST',
      body: this.buildPayload(config, context),
      authorizationToken: context.currentLicenseData?.token || null
    });

    return this.normalizeResponse(response, {
      token: context.currentLicenseData?.token || null
    });
  }

  async verify(config, context = {}) {
    const response = await this.request(config, '/licenses/verify-token', {
      method: 'POST',
      body: this.buildPayload(config, context),
      authorizationToken: context.currentLicenseData?.token || null
    });

    return this.normalizeResponse(response, {
      token: context.currentLicenseData?.token || null
    });
  }

  async refresh(config, context = {}) {
    return this.verify(config, context);
  }

  async status(config, context = {}) {
    const response = await this.request(
      config,
      `/licenses/${encodeURIComponent(config.licenseKey)}/status`,
      {
        method: 'GET',
        authorizationToken: context.currentLicenseData?.token || null
      }
    );

    return this.normalizeResponse(response, {
      token: context.currentLicenseData?.token || null
    });
  }
}

module.exports = new HttpLicenseProvider();
