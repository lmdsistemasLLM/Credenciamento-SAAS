// Cenarios pedidos pelo roteiro de integracao do License Control (Parte B):
// ativacao ok, CNPJ errado (403), token expirado -> reativa, revogada -> bloqueia,
// offline dentro e fora das 72h, limite de chamadas (429).
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const service = require('../../src/core/license/services/licenseValidationService');
const provider = require('../../src/core/license/providers/httpLicenseProvider');
const runtime = require('../../src/core/license/services/licenseRuntimeService');
const dataRepository = require('../../src/core/license/repositories/licenseDataRepository');
const cache = require('../../src/core/license/cache/encryptedLicenseCache');
const logService = require('../../src/core/license/services/licenseLogService');
const { verifyLicenseTokenLocally } = require('../../src/core/license/services/licenseTokenVerifier');
const { buildEffectiveConfig } = require('../../src/core/license/services/licenseConfigService');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' });
const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const HOUR = 60 * 60 * 1000;
const config = {
  licenseApiUrl: 'https://lc.test/api',
  licenseKey: 'LIC-1',
  licenseCnpj: '47645430000124',
  licenseProjectSlug: 'credenciamento-online-saas',
  licensePublicKey: PUBLIC_PEM,
  licenseCacheEncryptionKey: 'x'.repeat(32),
  licenseOfflineMaxHours: 72,
  licenseRevalidateMinutes: 60
};

const signToken = (claims = {}, options = {}) => jwt.sign({
  projectSlug: config.licenseProjectSlug,
  cnpj: config.licenseCnpj,
  effectiveBlockAt: new Date(Date.now() + 30 * 24 * HOUR).toISOString(),
  ...claims
}, options.key || privateKey, { algorithm: 'RS256', expiresIn: '30d', keyid: 'k1', ...(options.jwt || {}) });

const httpError = (status, message) => Object.assign(new Error(message), { responseStatus: status, licenseEndpoint: '/licenses/activate' });

// Isola banco, cache e logs: tudo em memoria.
const setup = (t, { activate, verify, fetchPublicKey } = {}) => {
  const store = new Map();
  const calls = [];
  const originals = {
    activate: provider.activate,
    verify: provider.verify,
    fetchPublicKey: provider.fetchPublicKey,
    upsert: dataRepository.upsertByLicenseKey,
    save: cache.save,
    record: logService.record,
    load: service.loadPersistedLicenseData
  };
  service.loadPersistedLicenseData = async () => null;
  provider.activate = async (...args) => { calls.push('activate'); return activate(...args); };
  provider.verify = async (...args) => { calls.push('verify'); return verify(...args); };
  provider.fetchPublicKey = fetchPublicKey || (async () => { throw new Error('offline'); });
  dataRepository.upsertByLicenseKey = async (key, data) => {
    const row = { ...(store.get(key) || {}), ...data, licenseKey: key, updatedAt: new Date() };
    store.set(key, row);
    return row;
  };
  cache.save = async () => {};
  logService.record = async () => {};
  t.after(() => {
    provider.activate = originals.activate;
    provider.verify = originals.verify;
    provider.fetchPublicKey = originals.fetchPublicKey;
    dataRepository.upsertByLicenseKey = originals.upsert;
    cache.save = originals.save;
    logService.record = originals.record;
    service.loadPersistedLicenseData = originals.load;
    runtime.clearRevalidation();
  });
  return { store, calls };
};

const sync = (persistedData = null, action = 'verify') => service.performRemoteSync(action, {
  config, persistedData, source: 'test', allowOffline: true
});

test('ativacao ok libera o acesso e guarda o token', async (t) => {
  const token = signToken();
  const { calls } = setup(t, {
    activate: async () => ({ valid: true, status: 'active', token, expiresAt: new Date(Date.now() + 10 * 24 * HOUR), effectiveBlockAt: new Date(Date.now() + 17 * 24 * HOUR), graceDays: 7, licenseId: 'lic-1' })
  });
  const state = await sync(null);
  assert.deepEqual(calls, ['activate']);
  assert.equal(state.isAllowed, true);
  assert.equal(state.currentStatus, 'active');
  assert.equal(state.licenseData.token, token);
  assert.equal(state.licenseData.rawResponse.publicKey.source, 'env');
});

test('CNPJ errado (403) bloqueia com a mensagem do License Control', async (t) => {
  setup(t, { activate: async () => { throw httpError(403, 'CNPJ nao confere com a licenca'); } });
  const state = await sync(null);
  assert.equal(state.isAllowed, false);
  assert.equal(state.currentStatus, 'blocked');
  assert.equal(state.lastError, 'CNPJ nao confere com a licenca');
});

test('token expirado no verify-token reativa antes de bloquear', async (t) => {
  const fresh = signToken();
  const { calls } = setup(t, {
    verify: async () => ({ valid: false, tokenProblem: true, error: 'Token expirado', status: 'blocked', token: 'old' }),
    activate: async () => ({ valid: true, status: 'active', token: fresh, effectiveBlockAt: new Date(Date.now() + 40 * 24 * HOUR) })
  });
  const state = await sync({ token: 'old', status: 'active' });
  assert.deepEqual(calls, ['verify', 'activate']);
  assert.equal(state.isAllowed, true);
  assert.equal(state.licenseData.token, fresh);
});

test('licenca revogada bloqueia sem tentar ativar de novo', async (t) => {
  const { calls } = setup(t, {
    verify: async () => ({ valid: false, tokenProblem: false, error: 'Licenca revogada', status: 'blocked', token: 'tok' })
  });
  const state = await sync({ token: 'tok', status: 'active' });
  assert.deepEqual(calls, ['verify']);
  assert.equal(state.isAllowed, false);
  assert.equal(state.lastError, 'Licenca revogada');
  assert.equal(state.licenseData.token, null);
});

test('fora do ar: libera dentro das 72h com token assinado valido', async (t) => {
  setup(t, { verify: async () => { throw new Error('fetch failed'); } });
  const persisted = {
    token: signToken(),
    status: 'active',
    lastOnlineValidation: new Date(Date.now() - 10 * HOUR),
    offlineUntil: new Date(Date.now() + 62 * HOUR),
    lastLocalCheckAt: new Date(Date.now() - 1000)
  };
  const state = await sync(persisted);
  assert.equal(state.offlineMode, true);
  assert.equal(state.isAllowed, true);
});

test('fora do ar: bloqueia depois das 72h', async (t) => {
  setup(t, { verify: async () => { throw new Error('fetch failed'); } });
  const state = await sync({
    token: signToken(),
    status: 'active',
    lastOnlineValidation: new Date(Date.now() - 80 * HOUR),
    offlineUntil: new Date(Date.now() - 8 * HOUR),
    lastLocalCheckAt: new Date(Date.now() - 1000)
  });
  assert.equal(state.offlineMode, true);
  assert.equal(state.isAllowed, false);
  assert.equal(state.blockReason, 'LICENSE_OFFLINE_WINDOW_EXPIRED');
});

test('fora do ar: bloqueia quando o token salvo nao tem assinatura valida', async (t) => {
  setup(t, { verify: async () => { throw new Error('fetch failed'); } });
  const state = await sync({
    token: signToken({}, { key: other.privateKey }),
    status: 'active',
    offlineUntil: new Date(Date.now() + 10 * HOUR),
    lastLocalCheckAt: new Date(Date.now() - 1000)
  });
  assert.equal(state.isAllowed, false);
  assert.equal(state.blockReason, 'LICENSE_TOKEN_INVALID');
});

test('429 mantem o ultimo estado valido', async (t) => {
  setup(t, { verify: async () => { throw httpError(429, 'Too many requests'); } });
  runtime.replaceState({ initialized: true, isAllowed: true, currentStatus: 'active' });
  const state = await sync({ token: 'tok', status: 'active' });
  assert.equal(state.isAllowed, true);
  assert.equal(state.currentStatus, 'active');
});

test('verificacao local: so RS256, confere projeto, CNPJ e carencia', () => {
  const ok = verifyLicenseTokenLocally({ token: signToken(), publicKey: PUBLIC_PEM, projectSlug: config.licenseProjectSlug, cnpj: '47.645.430/0001-24' });
  assert.equal(ok.valid, true);

  const hs = jwt.sign({ projectSlug: config.licenseProjectSlug }, 'segredo', { algorithm: 'HS256' });
  assert.equal(verifyLicenseTokenLocally({ token: hs, publicKey: PUBLIC_PEM }).valid, false);

  const none = jwt.sign({ projectSlug: config.licenseProjectSlug }, null, { algorithm: 'none' });
  assert.equal(verifyLicenseTokenLocally({ token: none, publicKey: PUBLIC_PEM }).valid, false);

  assert.equal(verifyLicenseTokenLocally({ token: signToken({ projectSlug: 'outro' }), publicKey: PUBLIC_PEM, projectSlug: config.licenseProjectSlug }).reason, 'LICENSE_PROJECT_MISMATCH');
  assert.equal(verifyLicenseTokenLocally({ token: signToken({ cnpj: '11111111000111' }), publicKey: PUBLIC_PEM, cnpj: config.licenseCnpj }).reason, 'LICENSE_CNPJ_MISMATCH');
  assert.equal(verifyLicenseTokenLocally({ token: signToken({ effectiveBlockAt: new Date(Date.now() - HOUR).toISOString() }), publicKey: PUBLIC_PEM }).reason, 'LICENSE_GRACE_ENDED');
});

test('busca a chave publica atual quando o kid do token nao bate com a configurada', async (t) => {
  const otherPem = other.publicKey.export({ type: 'spki', format: 'pem' });
  const token = signToken({}, { key: other.privateKey, jwt: { keyid: 'k2' } });
  setup(t, {
    activate: async () => ({ valid: true, status: 'active', token }),
    fetchPublicKey: async () => ({ alg: 'RS256', kid: 'k2', publicKey: otherPem })
  });
  const state = await sync(null);
  assert.equal(state.licenseData.rawResponse.publicKey.kid, 'k2');
  assert.equal(state.licenseData.rawResponse.publicKey.source, 'remote');
});

test('configuracao: .env tem prioridade sobre o banco e a janela offline nunca passa de 72h', () => {
  const effective = buildEffectiveConfig(
    { licenseKey: 'db-key', licenseCnpj: '1', licenseProjectSlug: 'db-slug', licenseApiUrl: 'https://db', licenseCacheEncryptionKey: 'db-cache', licenseOfflineMaxHours: 500, environment: 'production' },
    { LICENSE_KEY: 'env-key', PROJECT_SLUG: 'env-slug', LICENSE_PUBLIC_KEY: '-----BEGIN PUBLIC KEY-----\\nABC\\n-----END PUBLIC KEY-----', LICENSE_REVALIDATE_MINUTES: '30' }
  );
  assert.equal(effective.licenseKey, 'env-key');
  assert.equal(effective.licenseProjectSlug, 'env-slug');
  assert.equal(effective.licenseApiUrl, 'https://db');
  assert.equal(effective.licenseOfflineMaxHours, 72);
  assert.equal(effective.licenseRevalidateMinutes, 30);
  assert.equal(effective.licensePublicKey, '-----BEGIN PUBLIC KEY-----\nABC\n-----END PUBLIC KEY-----');
  assert.equal(buildEffectiveConfig(null, {}), null);
  assert.equal(buildEffectiveConfig(null, { LICENSE_KEY: 'k' }).licenseCacheEncryptionKey.length, 64);
});
