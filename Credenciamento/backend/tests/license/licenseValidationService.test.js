const test = require('node:test');
const assert = require('node:assert/strict');
const licenseValidationService = require('../../src/core/license/services/licenseValidationService');

test('mantem o sistema bloqueado quando license_config esta ausente', async () => {
  const licenseConfigService = require('../../src/core/license/services/licenseConfigService');
  const originalGetCurrentConfig = licenseConfigService.getCurrentConfig;

  licenseConfigService.getCurrentConfig = async () => null;

  try {
    const state = await licenseValidationService.initialize();

    assert.equal(state.currentStatus, 'inactive');
    assert.equal(state.isAllowed, false);
    assert.equal(state.blockReason, 'LICENSE_CONFIG_MISSING');
    assert.equal(state.requiresOnlineValidation, true);
  } finally {
    licenseConfigService.getCurrentConfig = originalGetCurrentConfig;
  }
});

test('bloqueia antes do controller quando a licenca nao permite acesso', async () => {
  const originalTouchRuntime = licenseValidationService.touchRuntime;

  licenseValidationService.touchRuntime = async () => ({
    isAllowed: false,
    blockReason: 'LICENSE_BLOCKED',
    nextValidationAt: null
  });

  try {
    await assert.rejects(
      () => licenseValidationService.assertAccessAllowed({
        requestId: 'blocked-request'
      }),
      (error) => {
        assert.equal(error.code, 'LICENSE_BLOCKED');
        assert.equal(error.statusCode, 403);
        return true;
      }
    );
  } finally {
    licenseValidationService.touchRuntime = originalTouchRuntime;
  }
});
