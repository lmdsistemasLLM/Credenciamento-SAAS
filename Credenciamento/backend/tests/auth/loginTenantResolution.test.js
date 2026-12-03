const test = require('node:test');
const assert = require('node:assert/strict');

const { resolveLoginUser } = require('../../src/saas/services/authService');

const tenantA = { id: 1, slug: 'empresa-a', name: 'Empresa A', isActive: true, deletedAt: null };
const tenantB = { id: 2, slug: 'empresa-b', name: 'Empresa B', isActive: true, deletedAt: null };
const tenantInativo = { id: 3, slug: 'inativa', name: 'Inativa', isActive: false, deletedAt: null };

function user(id, tenant, senha, extra = {}) {
  return {
    id,
    tenantId: tenant ? tenant.id : null,
    tenant: tenant || null,
    passwordHash: senha,
    isActive: true,
    deletedAt: null,
    role: { slug: tenant ? 'admin' : 'super-admin' },
    ...extra
  };
}

function deps(users) {
  return {
    findByEmailAndTenant: async (email, tenantId) => users.find((u) => u.tenantId === tenantId) || null,
    findGlobalByEmail: async () => users.find((u) => u.tenantId === null) || null,
    findAnyTenantByEmail: async () => users,
    comparePassword: async (senha, hash) => senha === hash
  };
}

test('sem empresa no link: entra na empresa do unico usuario com a senha certa', async () => {
  const result = await resolveLoginUser({
    email: 'a@x.com', senha: 's1', tenant: null,
    ...deps([user(10, tenantA, 's1')])
  });
  assert.equal(result.user.id, 10);
  assert.equal(result.actingTenant.slug, 'empresa-a');
});

test('mesmo e-mail em duas empresas com senhas diferentes: a senha decide', async () => {
  const result = await resolveLoginUser({
    email: 'a@x.com', senha: 's2', tenant: null,
    ...deps([user(10, tenantA, 's1'), user(11, tenantB, 's2')])
  });
  assert.equal(result.actingTenant.slug, 'empresa-b');
});

test('mesma senha em duas empresas: pede para escolher e depois aceita a escolha', async () => {
  const users = [user(10, tenantA, 's1'), user(11, tenantB, 's1')];
  await assert.rejects(
    resolveLoginUser({ email: 'a@x.com', senha: 's1', tenant: null, ...deps(users) }),
    (error) => {
      assert.equal(error.code, 'TENANT_SELECTION_REQUIRED');
      assert.deepEqual(error.details.map((t) => t.slug), ['empresa-a', 'empresa-b']);
      return true;
    }
  );

  const escolhido = await resolveLoginUser({
    email: 'a@x.com', senha: 's1', tenant: null, tenantSlug: 'empresa-b', ...deps(users)
  });
  assert.equal(escolhido.user.id, 11);
});

test('senha errada nao revela as empresas', async () => {
  await assert.rejects(
    resolveLoginUser({
      email: 'a@x.com', senha: 'errada', tenant: null,
      ...deps([user(10, tenantA, 's1'), user(11, tenantB, 's1')])
    }),
    (error) => error.code === 'INVALID_CREDENTIALS' && error.details.length === 0
  );
});

test('empresa inativa e ignorada', async () => {
  await assert.rejects(
    resolveLoginUser({
      email: 'a@x.com', senha: 's1', tenant: null,
      ...deps([user(10, tenantInativo, 's1')])
    }),
    (error) => error.code === 'INVALID_CREDENTIALS'
  );
});

test('link antigo de outra empresa ainda deixa o usuario entrar na dele', async () => {
  const result = await resolveLoginUser({
    email: 'a@x.com', senha: 's1', tenant: tenantB,
    ...deps([user(10, tenantA, 's1')])
  });
  assert.equal(result.actingTenant.slug, 'empresa-a');
});

test('link da propria empresa continua funcionando', async () => {
  const result = await resolveLoginUser({
    email: 'a@x.com', senha: 's1', tenant: tenantA,
    ...deps([user(10, tenantA, 's1'), user(11, tenantB, 's1')])
  });
  assert.equal(result.user.id, 10);
});

test('super admin global entra sem empresa', async () => {
  const result = await resolveLoginUser({
    email: 'root@x.com', senha: 'r', tenant: null,
    ...deps([user(1, null, 'r')])
  });
  assert.equal(result.user.id, 1);
  assert.equal(result.actingTenant, null);
});
