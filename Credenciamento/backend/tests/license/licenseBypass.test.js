const test = require('node:test');
const assert = require('node:assert/strict');
const { isLicenseBypassed } = require('../../src/core/license/licenseBypass');
const { getTenantLicenseBlock } = require('../../src/core/license/tenantSync/tenantLicensePolicy');

test('producao (sem AMBIENTE ou AMBIENTE=producao) exige licenca', () => {
  assert.equal(isLicenseBypassed({}), false);
  assert.equal(isLicenseBypassed({ AMBIENTE: 'producao' }), false);
  assert.equal(isLicenseBypassed({ AMBIENTE: 'Production' }), false);
});

test('homologacao e local dispensam a licenca', () => {
  assert.equal(isLicenseBypassed({ AMBIENTE: 'homologacao' }), true);
  assert.equal(isLicenseBypassed({ AMBIENTE: 'local' }), true);
});

test('LICENSE_ENFORCE=true volta a exigir na homologacao', () => {
  assert.equal(isLicenseBypassed({ AMBIENTE: 'homologacao', LICENSE_ENFORCE: 'true' }), false);
});

test('empresa com licenca suspensa nao e bloqueada na homologacao', () => {
  const tenant = { licenseControlTenantId: 'x', licenseActive: false, licenseStatus: 'suspended' };
  assert.equal(getTenantLicenseBlock(tenant, { AMBIENTE: 'homologacao' }), null);
  assert.equal(getTenantLicenseBlock(tenant, {}).code, 'TENANT_LICENSE_BLOCKED');
});
