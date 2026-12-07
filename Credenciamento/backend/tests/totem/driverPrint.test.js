const assert = require('node:assert/strict');
const test = require('node:test');
const { buildDriverHelperRenderSpec } = require('../../src/saas/totem/labelBuilder');
const languages = require('../../src/saas/totem/languages');

const legacyModel = {
  event: 'Encontro de Associados',
  printLayoutMode: 'LEGACY',
  labelWidth: 100,
  labelHeight: 50,
  activeQrcodeValue: 'https://wa.me/5511999998888',
  visibleFields: [
    { fieldId: 'nome', key: 'nome', label: 'Nome', value: 'Maria Aparecida da Silva' },
    { fieldId: 'empresa', key: 'empresa', label: 'Empresa', value: 'LMD Sistemas' }
  ]
};

test('DRIVER e uma linguagem aceita', () => {
  const resolved = languages.resolve({ printerLanguage: 'DRIVER' });
  assert.equal(resolved.language, 'DRIVER');
  assert.ok(resolved.provider);
});

test('layout padrao vira imagem com titulo, campos e QR para o driver', () => {
  const spec = buildDriverHelperRenderSpec(legacyModel, {});
  assert.equal(spec.mode, 'FREE_BITMAP_V1');
  assert.equal(spec.output, 'windows-driver');
  assert.equal(spec.dpi, 300);
  assert.equal(spec.diagnostics.driverSource, 'LEGACY');
  const types = spec.elements.map((element) => element.type);
  assert.ok(types.includes('title'));
  assert.ok(types.includes('qr'));
  assert.ok(spec.elements.some((element) => element.type === 'field' && /Maria/.test(element.value)));
});

test('layout padrao leva a logo quando o evento tem logo', () => {
  const spec = buildDriverHelperRenderSpec({ ...legacyModel, logoUrl: 'data:image/png;base64,iVBORw0KGgo=', header: { showLogo: true } }, {});
  const logo = spec.elements.find((element) => element.type === 'logo');
  assert.ok(logo);
  assert.match(logo.logoUrl, /^data:image/);
});
