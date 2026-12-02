const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateOfflineUntil,
  detectClockTampering,
  evaluateLicenseAccess
} = require('../../src/core/license/services/licenseStateEvaluator');
const { LICENSE_STATUSES } = require('../../src/core/license/types/licenseStatuses');

test('permite acesso quando a licenca esta ativa', () => {
  const result = evaluateLicenseAccess({
    now: new Date('2026-07-01T12:00:00.000Z'),
    status: LICENSE_STATUSES.ACTIVE
  });

  assert.equal(result.allowed, true);
  assert.equal(result.derivedStatus, LICENSE_STATUSES.ACTIVE);
  assert.equal(result.reasonCode, null);
});

test('permite carencia antes do bloqueio efetivo', () => {
  const result = evaluateLicenseAccess({
    now: new Date('2026-07-01T12:00:00.000Z'),
    status: LICENSE_STATUSES.GRACE,
    effectiveBlockAt: new Date('2026-07-02T12:00:00.000Z')
  });

  assert.equal(result.allowed, true);
  assert.equal(result.derivedStatus, LICENSE_STATUSES.GRACE);
});

test('bloqueia quando a carencia terminou', () => {
  const result = evaluateLicenseAccess({
    now: new Date('2026-07-03T12:00:00.000Z'),
    status: LICENSE_STATUSES.GRACE,
    effectiveBlockAt: new Date('2026-07-02T12:00:00.000Z')
  });

  assert.equal(result.allowed, false);
  assert.equal(result.derivedStatus, LICENSE_STATUSES.BLOCKED);
  assert.equal(result.reasonCode, 'LICENSE_GRACE_ENDED');
});

test('bloqueia quando a janela offline expirou', () => {
  const result = evaluateLicenseAccess({
    now: new Date('2026-07-05T12:00:00.000Z'),
    status: LICENSE_STATUSES.ACTIVE,
    offlineUntil: new Date('2026-07-04T12:00:00.000Z'),
    enforceOfflineDeadline: true
  });

  assert.equal(result.allowed, false);
  assert.equal(result.derivedStatus, LICENSE_STATUSES.EXPIRED);
  assert.equal(result.reasonCode, 'LICENSE_OFFLINE_WINDOW_EXPIRED');
});

test('detecta adulteracao de relogio local', () => {
  const result = detectClockTampering({
    now: new Date('2026-07-01T11:57:00.000Z'),
    lastLocalCheckAt: new Date('2026-07-01T12:00:00.000Z')
  });

  assert.equal(result, true);
});

test('limita o offlineUntil pela expiracao da licenca', () => {
  const offlineUntil = calculateOfflineUntil({
    now: new Date('2026-07-01T12:00:00.000Z'),
    offlineMaxHours: 72,
    expiresAt: new Date('2026-07-02T12:00:00.000Z')
  });

  assert.equal(offlineUntil.toISOString(), '2026-07-02T12:00:00.000Z');
});
