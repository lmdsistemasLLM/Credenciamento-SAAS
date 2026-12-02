const test = require('node:test');
const assert = require('node:assert/strict');

const { buildRefreshTokenCookieOptions } = require('../../src/shared/http/authCookieService');

test('refresh cookie follows the actual HTTP protocol instead of NODE_ENV', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousOverride = process.env.REFRESH_COOKIE_SECURE;
  process.env.NODE_ENV = 'production';
  delete process.env.REFRESH_COOKIE_SECURE;

  try {
    const options = buildRefreshTokenCookieOptions({
      secure: false,
      headers: {}
    });
    assert.equal(options.secure, false);
    assert.equal(options.httpOnly, true);
    assert.equal(options.path, '/api/v1/auth');
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    if (previousOverride === undefined) delete process.env.REFRESH_COOKIE_SECURE;
    else process.env.REFRESH_COOKIE_SECURE = previousOverride;
  }
});

test('refresh cookie is secure behind an HTTPS proxy', () => {
  const options = buildRefreshTokenCookieOptions({
    secure: false,
    headers: { 'x-forwarded-proto': 'https' }
  });
  assert.equal(options.secure, true);
});
