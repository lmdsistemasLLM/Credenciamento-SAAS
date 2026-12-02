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

test('ativa automaticamente quando ainda nao existe token local', async () => {
  const originalActivate = licenseValidationService.mergeRemoteSnapshot;
  const provider = require('../../src/core/license/providers/httpLicenseProvider');
  const originalProvider = {
    activate: provider.activate,
    verify: provider.verify,
    status: provider.status
  };
  const calls = [];

  provider.activate = async () => {
    calls.push('activate');
    return {
      status: 'active',
      token: 'central-token',
      expiresAt: '2026-12-31T00:00:00.000Z',
      rawResponse: { source: 'activate' }
    };
  };
  provider.verify = async () => {
    calls.push('verify');
    throw new Error('verify should not be called when token is absent');
  };
  provider.status = async () => {
    calls.push('status');
    return {
      status: 'active',
      token: 'central-token',
      expiresAt: '2026-12-31T00:00:00.000Z',
      rawResponse: { source: 'status' }
    };
  };

  try {
    const result = await licenseValidationService.synchronizeWithCentral('verify', {
      config: {
        licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
        licenseKey: 'test-license',
        licenseCnpj: '47.645.430/0001-24',
        licenseProjectSlug: 'credenciamento-online-saas',
        environment: 'production'
      },
      persistedData: null,
      payload: {}
    });

    assert.deepEqual(calls, ['activate', 'status']);
    assert.equal(result.remoteState.status, 'active');
    assert.equal(result.remoteState.token, 'central-token');
    assert.equal(result.operation.autoActivated, true);
    assert.equal(result.operation.authoritativeSource, 'status');
  } finally {
    licenseValidationService.mergeRemoteSnapshot = originalActivate;
    provider.activate = originalProvider.activate;
    provider.verify = originalProvider.verify;
    provider.status = originalProvider.status;
  }
});

test('usa o status direto da central como autoridade final mesmo quando o verify-token diverge', async () => {
  const provider = require('../../src/core/license/providers/httpLicenseProvider');
  const originalProvider = {
    activate: provider.activate,
    verify: provider.verify,
    status: provider.status
  };
  const calls = [];

  provider.activate = async () => {
    calls.push('activate');
    throw new Error('activate should not be called when token exists');
  };
  provider.verify = async () => {
    calls.push('verify');
    return {
      status: 'active',
      token: 'persisted-token',
      expiresAt: '2026-12-31T00:00:00.000Z',
      rawResponse: { source: 'verify-token' }
    };
  };
  provider.status = async () => {
    calls.push('status');
    return {
      status: 'blocked',
      token: 'persisted-token',
      effectiveBlockAt: '2026-07-01T00:00:00.000Z',
      rawResponse: { source: 'status' }
    };
  };

  try {
    const result = await licenseValidationService.synchronizeWithCentral('verify', {
      config: {
        licenseApiUrl: 'https://lmdsistemasdev.qzz.io',
        licenseKey: 'test-license',
        licenseCnpj: '47.645.430/0001-24',
        licenseProjectSlug: 'credenciamento-online-saas',
        environment: 'production'
      },
      persistedData: {
        token: 'persisted-token',
        status: 'active'
      },
      payload: {}
    });

    assert.deepEqual(calls, ['verify', 'status']);
    assert.equal(result.remoteState.status, 'blocked');
    assert.equal(result.operation.authoritativeSource, 'status');
  } finally {
    provider.activate = originalProvider.activate;
    provider.verify = originalProvider.verify;
    provider.status = originalProvider.status;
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
