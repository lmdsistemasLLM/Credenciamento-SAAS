const test = require('node:test');
const assert = require('node:assert/strict');
const httpLicenseProvider = require('../../src/core/license/providers/httpLicenseProvider');

const createResponse = (body, status = 200) => {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(body);
    }
  };
};

test('usa a API central da LMD com o prefixo /api/licenses', async () => {
  const originalFetch = global.fetch;
  const calls = [];

  global.fetch = async (url, options = {}) => {
    calls.push({
      url,
      method: options.method,
      headers: options.headers
    });

    return createResponse({
      success: true,
      data: {
        status: 'active',
        token: 'central-token'
      }
    });
  };

  try {
    const config = {
      licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
      licenseKey: 'LIC-001',
      licenseCnpj: '12345678000199',
      licenseProjectSlug: 'credenciamento',
      environment: 'production'
    };

    await httpLicenseProvider.activate(config, {});
    await httpLicenseProvider.verify(config, {
      currentLicenseData: { token: 'central-token' }
    });
    await httpLicenseProvider.status(config, {
      currentLicenseData: { token: 'central-token' }
    });

    assert.deepEqual(
      calls.map((call) => call.url),
      [
        'https://lmdsistemasdev.qzz.io/api/licenses/activate',
        'https://lmdsistemasdev.qzz.io/api/licenses/verify-token',
        'https://lmdsistemasdev.qzz.io/api/licenses/LIC-001/status'
      ]
    );
    assert.equal(calls[2].headers.authorization, 'Bearer central-token');
  } finally {
    global.fetch = originalFetch;
  }
});

test('nao duplica o segmento /api quando a configuracao ja o contem', async () => {
  const originalFetch = global.fetch;
  const urls = [];

  global.fetch = async (url) => {
    urls.push(url);

    return createResponse({
      success: true,
      data: {
        status: 'active'
      }
    });
  };

  try {
    await httpLicenseProvider.status(
      {
        licenseApiUrl: 'https://lmdsistemasdev.qzz.io/api',
        licenseKey: 'LIC-002',
        licenseCnpj: '12345678000199',
        licenseProjectSlug: 'credenciamento',
        environment: 'staging'
      },
      {}
    );

    assert.equal(
      urls[0],
      'https://lmdsistemasdev.qzz.io/api/licenses/LIC-002/status'
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test('preserva o token conhecido quando o endpoint de status nao o devolve', async () => {
  const originalFetch = global.fetch;

  global.fetch = async () => {
    return createResponse({
      success: true,
      data: {
        status: 'grace'
      }
    });
  };

  try {
    const response = await httpLicenseProvider.status(
      {
        licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
        licenseKey: 'LIC-003',
        licenseCnpj: '12345678000199',
        licenseProjectSlug: 'credenciamento',
        environment: 'production'
      },
      {
        currentLicenseData: {
          token: 'persisted-token'
        }
      }
    );

    assert.equal(response.status, 'grace');
    assert.equal(response.token, 'persisted-token');
  } finally {
    global.fetch = originalFetch;
  }
});

test('interpreta corretamente verify-token quando o status vem no topo e o payload vem em data', async () => {
  const originalFetch = global.fetch;

  global.fetch = async () => {
    return createResponse({
      valid: true,
      status: 'active',
      data: {
        projectSlug: 'credenciamento-online-saas',
        effectiveBlockAt: '2026-07-22T15:00:00.000Z',
        graceDays: 0
      }
    });
  };

  try {
    const response = await httpLicenseProvider.verify(
      {
        licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
        licenseKey: 'LIC-004',
        licenseCnpj: '12345678000199',
        licenseProjectSlug: 'credenciamento',
        environment: 'production'
      },
      {
        currentLicenseData: {
          token: 'persisted-token'
        }
      }
    );

    assert.equal(response.status, 'active');
    assert.equal(response.token, 'persisted-token');
    assert.equal(response.graceDays, 0);
    assert.equal(
      response.effectiveBlockAt.toISOString(),
      '2026-07-22T15:00:00.000Z'
    );
  } finally {
    global.fetch = originalFetch;
  }
});
