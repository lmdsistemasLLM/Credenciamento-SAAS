const test = require('node:test');
const assert = require('node:assert/strict');
const httpLicenseProvider = require('../../src/core/license/providers/httpLicenseProvider');

const createResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  async text() {
    return JSON.stringify(body);
  }
});

const config = {
  licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
  licenseKey: 'LIC-001',
  licenseApiKey: 'api-key-1',
  licenseCnpj: '12.345.678/0001-99',
  licenseProjectSlug: 'credenciamento-online-saas'
};

const withFetch = async (handler, run) => {
  const originalFetch = global.fetch;
  global.fetch = handler;
  try {
    await run();
  } finally {
    global.fetch = originalFetch;
  }
};

test('ativa e revalida nos endpoints do License Control com o corpo do contrato', async () => {
  const calls = [];
  await withFetch(async (url, options = {}) => {
    calls.push({ url, body: options.body ? JSON.parse(options.body) : null, headers: options.headers });
    return url.endsWith('/activate')
      ? createResponse({ token: 'tok', expiresAt: '2099-01-01T00:00:00.000Z', effectiveBlockAt: '2099-01-08T00:00:00.000Z', graceDays: 7, license: { _id: 'lic-1' }, group: { authorizedCnpjs: ['12345678000199'] } })
      : createResponse({ valid: true, status: 'active', data: { graceDays: 7 } });
  }, async () => {
    const activation = await httpLicenseProvider.activate(config);
    assert.equal(activation.valid, true);
    assert.equal(activation.status, 'active');
    assert.equal(activation.token, 'tok');
    assert.equal(activation.licenseId, 'lic-1');
    assert.deepEqual(activation.group.authorizedCnpjs, ['12345678000199']);

    const verification = await httpLicenseProvider.verify(config, { currentLicenseData: { token: 'tok' } });
    assert.equal(verification.valid, true);
    assert.equal(verification.token, 'tok');
  });

  assert.deepEqual(calls.map((call) => call.url), [
    'https://lmdsistemasdev.qzz.io/api/licenses/activate',
    'https://lmdsistemasdev.qzz.io/api/licenses/verify-token'
  ]);
  assert.deepEqual(calls[0].body, { licenseKey: 'LIC-001', cnpj: '12345678000199', projectSlug: 'credenciamento-online-saas' });
  assert.deepEqual(calls[1].body, { token: 'tok', projectSlug: 'credenciamento-online-saas', cnpj: '12345678000199' });
  assert.equal(calls[0].headers['x-api-key'], 'api-key-1');
});

test('nao duplica o segmento /api quando a configuracao ja o contem', async () => {
  const urls = [];
  await withFetch(async (url) => {
    urls.push(url);
    return createResponse({ token: 't' });
  }, async () => {
    await httpLicenseProvider.activate({ ...config, licenseApiUrl: 'https://lmdsistemasdev.qzz.io/api/' });
  });
  assert.equal(urls[0], 'https://lmdsistemasdev.qzz.io/api/licenses/activate');
});

test('ativacao depois do vencimento conta como carencia', async () => {
  await withFetch(async () => createResponse({ token: 't', expiresAt: '2020-01-01T00:00:00.000Z', effectiveBlockAt: '2099-01-01T00:00:00.000Z' }), async () => {
    const activation = await httpLicenseProvider.activate(config);
    assert.equal(activation.status, 'grace');
  });
});

test('verify-token valid=false bloqueia e marca problema de token quando for o caso', async () => {
  await withFetch(async () => createResponse({ valid: false, error: 'Token expirado' }), async () => {
    const result = await httpLicenseProvider.verify(config, { currentLicenseData: { token: 'old' } });
    assert.equal(result.valid, false);
    assert.equal(result.status, 'blocked');
    assert.equal(result.tokenProblem, true);
  });

  await withFetch(async () => createResponse({ valid: false, error: 'Licenca revogada' }), async () => {
    const result = await httpLicenseProvider.verify(config, { currentLicenseData: { token: 'old' } });
    assert.equal(result.valid, false);
    assert.equal(result.tokenProblem, false);
  });

  await withFetch(async () => createResponse({ valid: true, status: 'blocked' }), async () => {
    const result = await httpLicenseProvider.verify(config, { currentLicenseData: { token: 'old' } });
    assert.equal(result.valid, false);
  });
});

test('erro de regra de negocio vira erro com o status HTTP e a mensagem do License Control', async () => {
  await withFetch(async () => createResponse({ status: 'error', message: 'CNPJ nao confere' }, 403), async () => {
    await assert.rejects(() => httpLicenseProvider.activate(config), (error) => {
      assert.equal(error.responseStatus, 403);
      assert.equal(error.message, 'CNPJ nao confere');
      return true;
    });
  });
});
