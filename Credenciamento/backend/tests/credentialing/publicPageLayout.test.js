const test = require('node:test');
const assert = require('node:assert/strict');
const { updateTenantSettingsBodySchema } = require('../../src/saas/validators/tenantSchemas');

test('accepts every supported public page layout', () => {
  for (const publicPageLayout of ['classic', 'full-banner', 'corporate']) {
    const result = updateTenantSettingsBodySchema.safeParse({
      customSettings: {
        publicPage: { publicPageLayout }
      }
    });

    assert.equal(result.success, true, publicPageLayout);
  }
});

test('rejects an unknown public page layout', () => {
  const result = updateTenantSettingsBodySchema.safeParse({
    customSettings: {
      publicPage: { publicPageLayout: 'unknown-layout' }
    }
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues[0].path, ['customSettings', 'publicPage', 'publicPageLayout']);
});
