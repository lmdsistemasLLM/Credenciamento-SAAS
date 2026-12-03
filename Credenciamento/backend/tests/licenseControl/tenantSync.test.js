const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {
  createLicenseTenantSyncService,
  isValidSyncToken
} = require('../../src/core/license/tenantSync/licenseTenantSyncService');
const createLicenseTenantSyncRouter = require('../../src/core/license/tenantSync/licenseTenantSyncRoutes');
const { getTenantLicenseBlock } = require('../../src/core/license/tenantSync/tenantLicensePolicy');

const TOKEN = 'token-de-teste-123';

const createMemoryRepository = (initial = []) => {
  const rows = initial.map((row) => ({ ...row }));
  let nextId = rows.length + 1;
  return {
    rows,
    async findByLicenseControlId(id) { return rows.find((row) => row.licenseControlTenantId === id) || null; },
    async findUnlinkedByCnpj(cnpj) { return rows.find((row) => row.cnpj === cnpj && !row.licenseControlTenantId) || null; },
    async slugExists(slug) { return rows.some((row) => row.slug === slug); },
    async update(id, data) { Object.assign(rows.find((row) => row.id === id), data); },
    async create(data) { const row = { id: nextId++, ...data }; rows.push(row); return row; }
  };
};

const basePayload = (overrides = {}) => ({
  tenant_id: '7d1c2a4e-0000-4000-8000-000000000001',
  company_id: '7d1c2a4e-0000-4000-8000-000000000001',
  empresa: 'Feira Exemplo Ltda',
  nome_fantasia: 'Feira Exemplo',
  cnpj: '11.111.111/0001-11',
  produto: 'Credenciamento',
  status: 'active',
  validade: '2027-01-01T00:00:00.000Z',
  ativo: true,
  updated_at: '2026-11-17T12:00:00.000Z',
  group_id: null,
  group_name: null,
  ...overrides
});

const startServer = async (repository) => {
  const app = express();
  app.use(express.json());
  app.use('/api/internal/license-control', createLicenseTenantSyncRouter({
    service: createLicenseTenantSyncService({ repository }),
    getToken: () => TOKEN
  }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const url = `http://127.0.0.1:${server.address().port}/api/internal/license-control/tenants/sync`;
  const post = async (body, token = TOKEN) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  };
  return { server, post };
};

test('recusa com 401 quando o token nao confere ou nao vem', async () => {
  const repository = createMemoryRepository();
  const { server, post } = await startServer(repository);
  try {
    assert.equal((await post(basePayload(), 'token-errado')).status, 401);
    assert.equal((await post(basePayload(), null)).status, 401);
    assert.equal(repository.rows.length, 0);
  } finally {
    server.close();
  }
});

test('cria a empresa, atualiza, desativa e reativa pelo mesmo tenant_id', async () => {
  const repository = createMemoryRepository();
  const { server, post } = await startServer(repository);
  try {
    const created = await post(basePayload());
    assert.equal(created.status, 200);
    assert.deepEqual(created.body, { success: true, action: 'created' });
    assert.equal(repository.rows.length, 1);
    assert.equal(repository.rows[0].slug, 'feira-exemplo');
    assert.equal(repository.rows[0].cnpj, '11111111000111');
    assert.equal(repository.rows[0].licenseActive, true);

    const updated = await post(basePayload({ validade: '2028-01-01T00:00:00.000Z', updated_at: '2026-11-18T12:00:00.000Z' }));
    assert.deepEqual(updated.body, { success: true, action: 'updated' });
    assert.equal(repository.rows[0].licenseValidUntil.toISOString(), '2028-01-01T00:00:00.000Z');

    const disabled = await post(basePayload({ status: 'suspended', ativo: false, updated_at: '2026-11-19T12:00:00.000Z' }));
    assert.deepEqual(disabled.body, { success: true, action: 'disabled' });
    assert.equal(repository.rows[0].licenseActive, false);
    assert.equal(getTenantLicenseBlock(repository.rows[0]).code, 'TENANT_LICENSE_BLOCKED');

    const reactivated = await post(basePayload({ status: 'active', ativo: true, updated_at: '2026-11-20T12:00:00.000Z' }));
    assert.deepEqual(reactivated.body, { success: true, action: 'updated' });
    assert.equal(getTenantLicenseBlock(repository.rows[0]), null);
    assert.equal(repository.rows.length, 1);
  } finally {
    server.close();
  }
});

test('payload repetido e idempotente e aviso antigo e ignorado', async () => {
  const repository = createMemoryRepository();
  const { server, post } = await startServer(repository);
  try {
    await post(basePayload());
    const repeated = await post(basePayload());
    assert.equal(repeated.body.success, true);
    assert.equal(repository.rows.length, 1);

    await post(basePayload({ ativo: false, status: 'revoked', updated_at: '2026-11-20T00:00:00.000Z' }));
    const late = await post(basePayload({ ativo: true, updated_at: '2026-11-18T00:00:00.000Z' }));
    assert.equal(late.body.action, 'ignored');
    assert.equal(repository.rows[0].licenseActive, false);
  } finally {
    server.close();
  }
});

test('aceita campos extras e status desconhecido, decidindo pelo campo ativo', async () => {
  const repository = createMemoryRepository();
  const { server, post } = await startServer(repository);
  try {
    const result = await post(basePayload({ status: 'status_novo', campo_futuro: { x: 1 }, group_id: 'g-1', group_name: 'Grupo A' }));
    assert.equal(result.status, 200);
    assert.equal(result.body.action, 'created');
    assert.equal(repository.rows[0].licenseStatus, 'status_novo');
    assert.equal(repository.rows[0].licenseGroupName, 'Grupo A');
    assert.equal(getTenantLicenseBlock(repository.rows[0]), null);
  } finally {
    server.close();
  }
});

test('vincula empresa ja cadastrada pelo CNPJ em vez de duplicar', async () => {
  const repository = createMemoryRepository([{ id: 1, slug: 'feira-exemplo', name: 'Nome ajustado', cnpj: '11111111000111', licenseControlTenantId: null }]);
  const { server, post } = await startServer(repository);
  try {
    const result = await post(basePayload());
    assert.equal(result.body.action, 'updated');
    assert.equal(repository.rows.length, 1);
    assert.equal(repository.rows[0].licenseControlTenantId, basePayload().tenant_id);
    assert.equal(repository.rows[0].name, 'Nome ajustado');
  } finally {
    server.close();
  }
});

test('responde com erros quando faltam dados obrigatorios', async () => {
  const repository = createMemoryRepository();
  const { server, post } = await startServer(repository);
  try {
    const result = await post({ empresa: 'Sem id', ativo: 'talvez' });
    assert.equal(result.status, 422);
    assert.equal(result.body.success, false);
    assert.ok(result.body.errors.length >= 2);
    assert.equal(repository.rows.length, 0);
  } finally {
    server.close();
  }
});

test('regra por empresa: sem vinculo passa, a menos que LICENSE_REQUIRE_TENANT_SYNC esteja ligado', () => {
  assert.equal(getTenantLicenseBlock({ licenseControlTenantId: null }, {}), null);
  assert.equal(getTenantLicenseBlock({ licenseControlTenantId: null }, { LICENSE_REQUIRE_TENANT_SYNC: 'true' }).code, 'TENANT_LICENSE_MISSING');
  assert.equal(getTenantLicenseBlock({ licenseControlTenantId: 'x', licenseActive: null }, {}).code, 'TENANT_LICENSE_BLOCKED');
  assert.equal(getTenantLicenseBlock(null), null);
});

test('comparacao do token', () => {
  assert.equal(isValidSyncToken(`Bearer ${TOKEN}`, TOKEN), true);
  assert.equal(isValidSyncToken('Bearer ', TOKEN), false);
  assert.equal(isValidSyncToken(`Basic ${TOKEN}`, TOKEN), false);
  assert.equal(isValidSyncToken(`Bearer ${TOKEN}`, ''), false);
});
