const test = require('node:test');
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');

const {
  savePrinterConfigurationBodySchema,
  printTestBodySchema
} = require('../../src/saas/validators/totemSchemas');
const { createDefaultPrinterConfig } = require('../../src/saas/totem/totemDefaults');
const ipPrinterProvider = require('../../src/saas/totem/providers/ipPrinterProvider');
const printerLanguages = require('../../src/saas/totem/languages');
const { resolveAvailableLabelFields } = require('../../src/saas/totem/labelFieldCatalog');
const {
  buildBitmapTestPattern,
  buildQrBitmap,
  packBitmapInverted,
  packBitmapNormal
} = require('../../src/saas/totem/qrBitmap');
const {
  buildLabelModel,
  buildTsplMinimalTestPayload,
  buildTsplTestPayload,
  buildTsplLayoutTree,
  calculateSecondaryFieldPlacements,
  normalizeWhatsappNumber,
  sanitizeTsplText,
  resolveConfiguredLabelFields,
  resolveAutomaticLabelFields
} = require('../../src/saas/totem/labelBuilder');

test('WhatsApp number normalization handles Brazilian masked and international formats', () => {
  for (const value of [
    '(32) 99930-0690',
    '32 99930-0690',
    '+55 (32) 99930-0690',
    '5532999300690',
    '032999300690',
    '02132999300690'
  ]) {
    assert.equal(normalizeWhatsappNumber(value, '55'), '5532999300690');
  }
  assert.equal(normalizeWhatsappNumber('(11) 91234-5678', '55'), '5511912345678');
  assert.equal(normalizeWhatsappNumber('123', '55'), '');
  assert.equal(normalizeWhatsappNumber('', '55'), '');
});

test('real label WhatsApp QR resolves only the explicitly configured phone field', () => {
  const label = buildLabelModel({
    registrant: {
      publicId: 'participant-id',
      dataJson: {
        fields: [
          { fieldId: 'other-id', fieldKey: 'outro', value: '(31) 98888-7777' },
          { fieldId: 'phone-id', fieldKey: 'contato_real', value: '(32) 99930-0690' }
        ]
      }
    },
    event: { publicId: 'event-id', name: 'Evento' },
    totemSettings: {
      labelConfigJson: {
        printWhatsAppQrCode: true,
        fields: [],
        qr: {
          enabled: true,
          type: 'whatsapp',
          phoneFieldId: 'phone-id',
          phoneFieldKey: 'contato_real',
          defaultCountryCode: '55'
        }
      }
    }
  });

  assert.equal(label.activeQrcodeValue, 'https://wa.me/5532999300690');
  assert.equal(label.participantQrcode, '');
});

test('central label resolver reads every supported participant representation without semantic keys', () => {
  const fields = [
    'campo_a',
    { key: 'campo_b', order: 2 },
    { key: 'campo_c', order: 3 },
    { key: 'campo_d', order: 4 },
    { key: 'campo_e', order: 5 },
    { key: 'campo_f', order: 6 }
  ];
  const resolved = resolveConfiguredLabelFields({
    fieldConfig: fields,
    participantData: {
      campo_a: 'raiz',
      dataJson: {
        fields: [{ fieldKey: 'campo_b', label: 'B', value: 'estruturado' }],
        normalized: { campo_c: 'normalizado-interno' }
      },
      normalizedJson: { campo_d: 'normalizado' },
      answers: { campo_e: 0 },
      customFields: { campo_f: false }
    }
  });

  assert.deepEqual(resolved.map((field) => field.value), [
    'raiz',
    'estruturado',
    'normalizado-interno',
    'normalizado',
    '0',
    'false'
  ]);
});

test('central label resolver preserves stable order and legacy defaults', () => {
  const resolved = resolveConfiguredLabelFields({
    fieldConfig: [
      { key: 'campo_c', order: 20 },
      { key: 'campo_a', order: 10 },
      { key: 'campo_b', order: 10, column: 2 }
    ],
    participantData: {
      registration: {
        campo_a: 'A',
        campo_b: 'B',
        campo_c: 'C'
      }
    }
  });

  assert.deepEqual(resolved.map((field) => field.key), ['campo_a', 'campo_b', 'campo_c']);
  assert.equal(resolved[0].role, 'secondary');
  assert.equal(resolved[1].column, 2);
  assert.equal(resolved.every((field) => field.visible), true);
});

test('central label resolver hides only optional empty fields', () => {
  const resolved = resolveConfiguredLabelFields({
    fieldConfig: [
      { key: 'campo_a', optional: true },
      { key: 'campo_b', optional: false },
      { key: 'campo_c', visible: false }
    ],
    participantData: {}
  });

  assert.deepEqual(resolved.map((field) => field.key), ['campo_b']);
  assert.equal(resolved[0].value, '');
});

test('central label resolver prefers fieldId and reports orphan references without aliases', () => {
  const formFields = [
    { fieldId: 'id-a', key: 'campo_a', label: 'Campo A' },
    { fieldId: 'id-b', key: 'campo_b', label: 'Campo B' }
  ];
  const resolved = resolveConfiguredLabelFields({
    fieldConfig: [
      { fieldId: 'id-b', key: 'chave-antiga', order: 1 },
      { key: 'campo_a', order: 2 },
      { key: 'campo_inexistente', order: 3 }
    ],
    participantData: {
      dataJson: {
        fields: [
          { fieldId: 'id-a', fieldKey: 'campo_a', value: 'A' },
          { fieldId: 'id-b', fieldKey: 'campo_b', value: 'B' }
        ]
      }
    },
    formFields
  });

  assert.deepEqual(resolved.map((field) => field.key), ['campo_b', 'campo_a']);
  assert.deepEqual(resolved.map((field) => field.value), ['B', 'A']);
  assert.deepEqual(resolved.orphanFields.map((field) => field.key), ['campo_inexistente']);
});

test('central label resolver reports all configured fields as orphaned when form changed', () => {
  const resolved = resolveConfiguredLabelFields({
    fieldConfig: ['campo_a', 'campo_b'],
    participantData: { campo_a: 'nao-deve-ser-usado' },
    formFields: [{ fieldId: 'id-c', key: 'campo_c', label: 'Campo C' }]
  });

  assert.equal(resolved.length, 0);
  assert.equal(resolved.orphanFields.length, 2);
});

test('label model passes one, three and five configured fields to the same composition input', () => {
  for (const count of [1, 3, 5]) {
    const fields = Array.from({ length: count }, (_, index) => ({
      key: `campo_${index}`,
      label: `Rotulo ${index}`,
      order: index
    }));
    const participantData = Object.fromEntries(
      fields.map((field, index) => [field.key, `Valor ${index}`])
    );
    const model = buildLabelModel({
      registrant: {
        ...participantData,
        form: {
          structureJson: {
            items: fields.map((field, index) => ({
              id: `id-${index}`,
              name: field.key,
              label: field.label,
              type: 'text',
              visible: true
            }))
          }
        }
      },
      event: { name: '' },
      totemSettings: {
        layoutJson: {},
        labelConfigJson: { fields },
        printerConfigJson: {}
      }
    });

    assert.equal(model.visibleFields.length, count);
  }
});

test('automatic fields use the published form as source and only reuse matching visual preferences', () => {
  const publishedFormFields = [
    { fieldId: 'id-a', key: 'campo_a', label: 'Campo A', order: 0, required: true },
    { fieldId: 'id-b', key: 'campo_b', label: 'Campo B', order: 1, required: false },
    { fieldId: 'id-c', key: 'campo_c', label: 'Campo C', order: 2, required: false }
  ];
  const resolved = resolveAutomaticLabelFields({
    publishedFormFields,
    registrationData: {
      dataJson: {
        fields: [
          { fieldId: 'id-a', fieldKey: 'campo_a', value: 'A' },
          { fieldId: 'id-b', fieldKey: 'campo_b', value: 0 },
          { fieldId: 'id-c', fieldKey: 'campo_c', value: false }
        ]
      }
    },
    legacyLabelConfig: [
      { key: 'campo_b', role: 'metadata', showLabel: false, column: 2 },
      { key: 'campo_obsoleto', role: 'primary' }
    ]
  });

  assert.deepEqual(resolved.map((field) => field.key), ['campo_a', 'campo_b', 'campo_c']);
  assert.deepEqual(resolved.map((field) => field.value), ['A', '0', 'false']);
  assert.equal(resolved[1].role, 'metadata');
  assert.equal(resolved[1].showLabel, false);
  assert.equal(resolved[1].column, 2);
  assert.equal(resolved.some((field) => field.key === 'campo_obsoleto'), false);
});

test('automatic fields omit an empty optional published field without requiring label configuration', () => {
  const resolved = resolveAutomaticLabelFields({
    publishedFormFields: [
      { fieldId: 'id-a', key: 'campo_a', label: 'Campo A', order: 0, required: true },
      { fieldId: 'id-b', key: 'campo_b', label: 'Campo B', order: 1, required: false }
    ],
    registrationData: { campo_a: 'A', campo_b: '' },
    legacyLabelConfig: []
  });

  assert.deepEqual(resolved.map((field) => field.key), ['campo_a']);
});

test('available field catalog groups real form, registration, event and system contracts', () => {
  const fields = resolveAvailableLabelFields({
    event: {
      name: 'Evento',
      startsAt: new Date('2026-08-01T10:00:00Z'),
      city: 'Cidade real'
    },
    forms: [{
      structureJson: {
        items: [{ id: 'id-a', name: 'campo_a', label: 'Campo A', type: 'text', visible: true }]
      }
    }],
    registration: {
      publicId: 'registro-publico',
      registeredAt: new Date('2026-07-01T10:00:00Z'),
      normalizedJson: { campo_extra: 'valor' },
      dataJson: {},
      form: { structureJson: { items: [] } },
      checkins: [{ checkedInAt: new Date('2026-07-02T10:00:00Z') }]
    }
  });

  assert.deepEqual(new Set(fields.map((field) => field.source)), new Set([
    'form', 'registration', 'event', 'system'
  ]));
  assert.equal(fields.some((field) => field.key === 'event.startsAt'), true);
  assert.equal(fields.some((field) => field.key === 'system.checkedInAt'), true);
});

test('label model ignores non-form sources in the simplified selection contract', () => {
  const model = buildLabelModel({
    registrant: {
      publicId: 'registro-publico',
      registeredAt: new Date('2026-07-01T10:00:00Z'),
      dataJson: {},
      normalizedJson: {},
      form: { structureJson: { items: [] } },
      checkins: [{ checkedInAt: new Date('2026-07-02T11:30:00Z') }]
    },
    event: {
      name: 'Evento configurado',
      startsAt: new Date('2026-08-01T10:00:00Z')
    },
    totemSettings: {
      layoutJson: {},
      labelConfigJson: {
        fields: [
          { fieldId: 'event:startsAt', key: 'event.startsAt', label: 'Início', source: 'event' },
          { fieldId: 'system:checkedInAt', key: 'system.checkedInAt', label: 'Check-in', source: 'system' }
        ]
      },
      printerConfigJson: {}
    }
  });

  assert.deepEqual(model.visibleFields, []);
});

test('label model derives generic field content and visual roles from Totem configuration', () => {
  const model = buildLabelModel({
    registrant: {
      dataJson: {
        fields: [
          { fieldKey: 'campo-dinamico-a', label: 'Rotulo original A', value: 'Valor A' },
          { fieldKey: 'campo-dinamico-b', label: 'Rotulo original B', value: 'Valor B' },
          { fieldKey: 'campo-oculto', label: 'Oculto', value: 'Nao renderizar' }
        ]
      },
      form: {
        structureJson: {
          items: [
            { id: 'id-a', name: 'campo-dinamico-a', label: 'Rotulo original A', type: 'text' },
            { id: 'id-b', name: 'campo-dinamico-b', label: 'Rotulo original B', type: 'text' },
            { id: 'id-c', name: 'campo-oculto', label: 'Oculto', type: 'text' }
          ]
        }
      }
    },
    event: { name: 'Identidade configurada' },
    totemSettings: {
      layoutJson: {},
      labelConfigJson: {
        header: { showEventName: false },
        layout: { columns: 2 },
        fields: [
          {
            key: 'campo-dinamico-b',
            label: 'Rotulo configurado B',
            role: 'primary',
            order: 20,
            showLabel: false
          },
          {
            key: 'campo-dinamico-a',
            role: 'metadata',
            order: 10,
            labelPosition: 'inline'
          },
          {
            key: 'campo-oculto',
            role: 'hidden',
            order: 1
          }
        ]
      },
      printerConfigJson: { labelWidth: 100, labelHeight: 40 }
    }
  });

  assert.deepEqual(model.visibleFields.map((field) => field.key), [
    'campo-dinamico-a',
    'campo-dinamico-b'
  ]);
  assert.equal(model.visibleFields[0].role, 'metadata');
  assert.equal(model.visibleFields[0].label, 'Rotulo original A');
  assert.equal(model.visibleFields[1].role, 'primary');
  assert.equal(model.visibleFields[1].label, 'Rotulo configurado B');
  assert.equal(model.visibleFields[1].showLabel, false);
  assert.equal(model.header.showEventName, false);
  assert.equal(model.labelLayout.columns, 2);
});

test('printer defaults separate RAW transport from TSPL language', () => {
  const config = createDefaultPrinterConfig();

  assert.equal(config.connectionType, 'windows');
  assert.equal(config.transportMode, 'raw');
  assert.equal(config.printerLanguage, 'TSPL');
  assert.equal(config.model, 'TSPL');
});

test('automatic detection identifies common printer manufacturers', () => {
  assert.equal(printerLanguages.detectLanguage({ printerName: 'Zebra ZD220' }).language, 'ZPL');
  assert.equal(printerLanguages.detectLanguage({ printerName: 'Elgin L42' }).language, 'TSPL');
  assert.equal(printerLanguages.detectLanguage({ printerName: 'Epson TM-T20' }).language, 'ESC/POS');
  assert.equal(printerLanguages.detectLanguage({ printerName: 'Fabricante desconhecido' }).language, null);
});

test('TSPL provider applies speed, density, offsets and real label content', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const payloadBuffer = provider.buildLabel({
    event: 'Feira White Label',
    logoFallback: 'FW',
    visibleFields: [
      { label: 'Nome', value: 'Participante de Teste' },
      { label: 'Empresa', value: 'Empresa Exemplo' },
      { label: 'Cidade', value: 'Sao Paulo' }
    ],
    activeQrcodeValue: 'https://wa.me/5511912345678'
  }, {
    speed: 'low', density: 8, offsetHorizontal: 1, offsetVertical: -1,
    labelWidth: 100, labelHeight: 40, dpi: 203
  });
  const payload = payloadBuffer.toString('ascii');

  assert.equal(Buffer.isBuffer(payloadBuffer), true);
  assert.match(payload, /SPEED 2/);
  assert.match(payload, /DENSITY 8/);
  assert.match(payload, /REFERENCE 8,-8/);
  assert.match(payload, /Feira White Label/);
  assert.match(payload, /PARTICIPANTE DE TESTE/);
  assert.match(payload, /BITMAP/);
  assert.equal(payload.endsWith('PRINT 1,1\r\n'), true);
  assert.deepEqual(
    [...payloadBuffer.subarray(-11)],
    [0x50, 0x52, 0x49, 0x4e, 0x54, 0x20, 0x31, 0x2c, 0x31, 0x0d, 0x0a]
  );
});

test('minimal TSPL test label is ASCII, has no BOM and ends with CRLF', () => {
  const payload = buildTsplMinimalTestPayload('CONTEUDO TESTE');
  const text = payload.toString('ascii');

  assert.equal(Buffer.isBuffer(payload), true);
  assert.equal(text, [
    'SIZE 100 mm,40 mm',
    'GAP 3 mm,0 mm',
    'SPEED 4',
    'DENSITY 8',
    'DIRECTION 1',
    'REFERENCE 0,0',
    'CLS',
    'TEXT 40,40,"3",0,2,2,"CONTEUDO TESTE"',
    'PRINT 1,1',
    ''
  ].join('\r\n'));
  assert.equal(payload.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false);
  assert.equal(text.includes('QRCODE'), false);
  assert.equal(text.includes('BARCODE'), false);
  assert.equal(text.includes('BOX'), false);
  assert.equal(text.includes('BAR '), false);
});

test('TSPL stage 2 adds only the border to the minimal ASCII label', () => {
  const text = buildTsplTestPayload(2, '', 'CONTEUDO TESTE').toString('ascii');

  assert.match(text, /\r\nBOX 2,2,797,318,2\r\n/);
  assert.match(text, /\r\nTEXT 40,40,"3",0,2,2,"CONTEUDO TESTE"\r\n/);
  assert.equal(text.includes('QRCODE'), false);
  assert.equal(text.includes('BARCODE'), false);
  assert.equal(text.includes('BAR '), false);
  assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
});

test('TSPL stage 4 adds QR bitmap without barcode or full participant layout', () => {
  const text = buildTsplTestPayload(4, 'https://wa.me/5511912345678', 'CONTEUDO TESTE').toString('ascii');

  assert.match(text, /\r\nBOX 2,2,797,318,2\r\n/);
  assert.match(text, /\r\nTEXT 40,40,"3",0,2,2,"CONTEUDO TESTE"\r\n/);
  assert.match(text, /\r\nBITMAP 600,40,\d+,\d+,0,/);
  assert.equal(text.includes('BARCODE'), false);
  assert.equal(text.includes('Nome:'), false);
  assert.equal(text.includes('Empresa:'), false);
  assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
});

test('TSPL text sanitizer removes accents and unsafe characters', () => {
  assert.equal(
    sanitizeTsplText('Acentuação: São Paulo, ação, impressão'),
    'Acentuacao: Sao Paulo, acao, impressao'
  );
  assert.equal(sanitizeTsplText('Texto "entre aspas"'), "Texto 'entre aspas'");
});

test('TSPL layout rejects QR payloads that are not absolute HTTP URLs', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const invalidValues = [
    'TOTEM-TEST:123',
    'evento=123&id=456',
    '/checkin/123',
    'javascript:alert(1)'
  ];

  for (const activeQrcodeValue of invalidValues) {
    const text = provider.buildLabel({
      event: 'Evento',
      visibleFields: [],
      activeQrcodeValue
    }, {
      labelWidth: 100,
      labelHeight: 40,
      dpi: 203
    }).toString('ascii');

    assert.equal(text.includes('QRCODE'), false);
  }
});

test('complete TSPL layout embeds one QR bitmap and ends with one PRINT plus CRLF', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const payload = provider.buildLabel({
    event: 'PodShow São Paulo',
    logoFallback: 'PS',
    visibleFields: [
      { label: 'Nome', value: 'Participante de Ação' },
      { label: 'Empresa', value: 'Impressão Exemplo' },
      { label: 'Cidade', value: 'São Paulo' }
    ],
    activeQrcodeValue: 'https://wa.me/5511912345678',
    diagnostic: false
  }, {
    speed: 'normal',
    density: 8,
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  });
  const text = payload.toString('ascii');

  assert.equal(text.includes('São'), false);
  assert.match(text, /PodShow Sao Paulo/);
  assert.match(text, /PARTICIPANTE DE ACAO/);
  assert.match(text, /IMPRESSAO EXEMPLO/);
  assert.match(text, /BITMAP/);
  assert.equal(text.includes('QRCODE'), false);
  assert.equal((text.match(/PRINT 1,1/g) || []).length, 1);
  assert.equal(text.includes('BARCODE'), false);
  assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
  assert.equal(payload.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false);
});

test('TSPL layout reuses the full width when QR Code is disabled', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    event: 'Evento White Label',
    visibleFields: [{ key: 'name', label: 'Nome', value: 'Participante' }],
    activeQrcodeValue: ''
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  assert.equal(text.includes('QRCODE'), false);
  assert.equal((text.match(/\r\nBAR /g) || []).length, 1);
  const headerRule = text.match(/BAR (\d+),\d+,(\d+),2/);
  assert.ok(headerRule);
  assert.ok(Number(headerRule[1]) >= 24);
  assert.ok(Number(headerRule[1]) + Number(headerRule[2]) <= 776);
  assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
});

test('TSPL layout distributes six published fields dynamically', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    event: 'Congresso',
    visibleFields: [
      { key: 'name', label: 'Nome', value: 'Maria da Silva' },
      { key: 'city', label: 'Cidade', value: 'Sao Paulo' },
      { key: 'company', label: 'Empresa', value: 'Empresa Exemplo' },
      { key: 'role', label: 'Cargo', value: 'Diretora' },
      { key: 'ingressType', label: 'Categoria', value: 'VIP' },
      { key: 'phone', label: 'Telefone', value: '11999999999' }
    ],
    activeQrcodeValue: 'https://wa.me/5511999999999'
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  for (const label of ['Nome', 'Cidade', 'Empresa', 'Cargo', 'Categoria', 'Telefone']) {
    assert.match(text, new RegExp(`"${label}"`));
  }
  const fieldColumns = [...text.matchAll(/TEXT (\d+),\d+,"0",0,1,1,"(?:Cidade|Empresa|Cargo|Categoria|Telefone)"/g)]
    .map((match) => Number(match[1]));
  assert.ok(new Set(fieldColumns).size >= 2);
  assert.match(text, /BITMAP/);
  assert.equal(text.includes('BARCODE'), false);
});

test('generic White Label layout supports no fields and no header', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    event: 'conteudo-nao-renderizado',
    header: { showLogo: false, showEventName: false },
    visibleFields: [],
    activeQrcodeValue: ''
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  assert.equal(text.includes('TEXT '), false);
  assert.equal(text.includes('QRCODE'), false);
  assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
});

test('generic roles, order and forced columns control hierarchy without semantic keys', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    header: { showLogo: false, showEventName: false },
    labelLayout: { columns: 2 },
    visibleFields: [
      { key: 'campo-z', label: 'Rotulo Z', value: 'Valor Z', role: 'secondary', order: 30 },
      { key: 'campo-a', label: 'Rotulo A', value: 'Valor principal', role: 'primary', order: 20 },
      { key: 'campo-b', label: 'Rotulo B', value: 'Valor B', role: 'secondary', order: 10 }
    ],
    activeQrcodeValue: ''
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  assert.ok(text.indexOf('"Rotulo A"') < text.indexOf('"Rotulo B"'));
  const secondaryXs = [...text.matchAll(/TEXT (\d+),\d+,"0",0,1,1,"Rotulo [BZ]"/g)]
    .map((match) => Number(match[1]));
  assert.equal(new Set(secondaryXs).size, 2);
});

test('generic primary field wraps into two measured lines when space is available', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    header: { showLogo: false, showEventName: false },
    visibleFields: [{
      key: 'campo-longo',
      label: 'Identificador',
      value: 'Conteudo configuravel extenso que deve ocupar duas linhas sem invadir qualquer outra regiao',
      role: 'primary',
      order: 1
    }],
    activeQrcodeValue: ''
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  assert.equal((text.match(/,"3",0,1,1,/g) || []).length, 2);
});

test('generic labels can be hidden or rendered inline', () => {
  const provider = printerLanguages.providers.get('TSPL');
  const text = provider.buildLabel({
    header: { showLogo: false, showEventName: false },
    visibleFields: [
      {
        key: 'campo-1',
        label: 'Nao exibir',
        value: 'Valor isolado',
        role: 'primary',
        showLabel: false
      },
      {
        key: 'campo-2',
        label: 'Inline',
        value: 'Valor lateral',
        role: 'secondary',
        labelPosition: 'inline'
      }
    ],
    activeQrcodeValue: ''
  }, {
    labelWidth: 100,
    labelHeight: 40,
    dpi: 203
  }).toString('ascii');

  assert.equal(text.includes('Nao Exibir'), false);
  const inlineLabel = text.match(/TEXT (\d+),(\d+),"0",0,1,1,"Inline"/);
  const inlineValue = text.match(/TEXT (\d+),(\d+),"2",0,1,1,"VALOR LATERAL"/);
  assert.ok(inlineLabel);
  assert.ok(inlineValue);
  assert.equal(inlineLabel[2], inlineValue[2]);
  assert.ok(Number(inlineValue[1]) > Number(inlineLabel[1]));
});

test('responsive TSPL regions adapt to 100x40, 80x30 and 60x40 labels', () => {
  const provider = printerLanguages.providers.get('TSPL');
  for (const [labelWidth, labelHeight] of [[100, 40], [80, 30], [60, 40]]) {
    const text = provider.buildLabel({
      event: 'Evento Responsivo',
      visibleFields: [
        { key: 'campo_a', label: 'nome completo', value: 'Participante com nome extenso', role: 'primary', order: 1 },
        { key: 'campo_b', label: 'telefone', value: '(32) 99999-9999', role: 'secondary', order: 2 },
        { key: 'campo_c', label: 'empresa', value: 'Organizacao', role: 'secondary', order: 3 }
      ],
      activeQrcodeValue: 'https://wa.me/5511912345678'
    }, {
      labelWidth,
      labelHeight,
      dpi: 203
    }).toString('ascii');

    assert.match(text, /"Nome Completo"/);
    assert.match(text, /"PARTICIPANTE/);
    assert.match(text, /BITMAP/);
    assert.equal(text.endsWith('PRINT 1,1\r\n'), true);
  }
});

test('secondary TSPL fields advance a measured vertical cursor without overlap', () => {
  const tree = buildTsplLayoutTree({
    event: 'Evento',
    visibleFields: [
      { key: 'principal', label: 'campo principal', value: 'Valor principal', role: 'primary', order: 1 },
      { key: 'a', label: 'rotulo a', value: 'Valor A com duas linhas quando necessario', role: 'secondary', order: 2 },
      { key: 'b', label: 'rotulo b', value: 'Valor B', role: 'secondary', order: 3 },
      { key: 'c', label: 'rotulo c', value: 'Valor C', role: 'secondary', order: 4 },
      { key: 'd', label: 'rotulo d', value: 'Valor D', role: 'secondary', order: 5 }
    ],
    activeQrcodeValue: ''
  }, {
    labelWidthDots: 800,
    labelHeightDots: 320,
    marginLeft: 16,
    marginRight: 16,
    marginTop: 14,
    marginBottom: 14
  });
  const placements = calculateSecondaryFieldPlacements(tree.content);
  const columns = placements.reduce((result, placement) => {
    if (!result.has(placement.column)) {
      result.set(placement.column, []);
    }
    result.get(placement.column).push(placement);
    return result;
  }, new Map());

  for (const column of columns.values()) {
    for (let index = 1; index < column.length; index += 1) {
      const previous = column[index - 1];
      const current = column[index];
      assert.ok(
        current.y >= previous.y + previous.blockHeight + tree.content.grid.fieldBlockGap,
        `field ${current.field.key} overlaps ${previous.field.key}`
      );
    }
  }
  assert.ok(tree.content.grid.labelValueGap >= 6);
  assert.ok(tree.content.grid.fieldBlockGap >= 8);
  assert.ok(tree.content.grid.valueFontScale > tree.content.grid.labelFontScale);
  for (const placement of placements) {
    assert.ok(placement.labelHeight > 0);
    assert.ok(placement.blockHeight > placement.labelHeight);
  }
});

test('QR region keeps a proportional safety margin away from text content', () => {
  const tree = buildTsplLayoutTree({
    event: 'Evento',
    visibleFields: [
      { key: 'campo', label: 'campo', value: 'Valor', role: 'primary', order: 1 }
    ],
    activeQrcodeValue: 'https://wa.me/5511912345678'
  }, {
    labelWidthDots: 800,
    labelHeightDots: 320,
    marginLeft: 16,
    marginRight: 16,
    marginTop: 14,
    marginBottom: 14
  });
  const contentRight = tree.content.x + tree.content.width;

  assert.ok(tree.qr.separatorX - contentRight >= 12);
  assert.ok(tree.qr.x > tree.qr.separatorX);
});

test('QR bitmap is monochrome, integer-scaled, H corrected and has four-module quiet zone', () => {
  const qr = buildQrBitmap('https://wa.me/5511912345678', {
    dotsPerMm: 203 / 25.4,
    regionMm: 22,
    matrixAreaMm: 20
  });

  assert.equal(qr.errorCorrection, 'H');
  assert.equal(qr.quietZoneModules, 4);
  assert.equal(Number.isInteger(qr.moduleDots), true);
  assert.ok(qr.moduleDots > 0);
  assert.equal(qr.bitmapWidth, (qr.moduleCount + 8) * qr.moduleDots);
  assert.equal(qr.bitmap.length, qr.widthBytes * qr.bitmapHeight);
  assert.equal(qr.diagnostic.bitmapMode, 0);
  assert.equal(qr.diagnostic.bitOrder, 'MSB_FIRST');
  assert.equal(qr.diagnostic.inverted, false);
  assert.equal(qr.diagnostic.paddingBitsPerRow, 4);
  for (let row = 0; row < qr.bitmapHeight; row += 1) {
    assert.equal(qr.bitmap[(row * qr.widthBytes) + qr.widthBytes - 1] & 0x0f, 0x0f);
  }

  const png = PNG.sync.read(qr.diagnosticPng);
  assert.equal(png.width, qr.bitmapWidth);
  assert.equal(png.height, qr.bitmapHeight);
  assert.equal(png.data[0], 255);
  assert.ok(qr.diagnostic.darkPixelCount > 0);
  assert.ok(qr.diagnostic.lightPixelCount > qr.diagnostic.darkPixelCount);
});

test('TSPL bitmap uses zero for black, one for white and MSB-first ordering', () => {
  const isDark = (x, y) => (
    (x === 0 && y === 0)
    || (x === 7 && y === 0)
    || (x === 0 && y === 7)
  );
  const normal = packBitmapNormal({ width: 8, height: 8, isDark });
  const inverted = packBitmapInverted({ width: 8, height: 8, isDark });

  assert.equal(normal.bitmap[0], 0x7e);
  assert.equal(normal.bitmap[7], 0x7f);
  assert.equal(inverted.bitmap[0], 0x81);
  assert.equal(inverted.bitmap[7], 0x80);
});

test('minimal square, checkerboard and orientation bitmap patterns preserve a white background', () => {
  const square = buildBitmapTestPattern('square');
  const checkerboard = buildBitmapTestPattern('checkerboard');
  const orientation = buildBitmapTestPattern('orientation', 8, 8);

  assert.equal(square.bitmap[0], 0xff);
  assert.equal(checkerboard.bitmap[0], 0x00);
  assert.equal(checkerboard.bitmap[8 * checkerboard.widthBytes], 0xff);
  assert.equal(orientation.bitmap[0], 0x7e);
  assert.equal(orientation.bitmap[7], 0x7f);
});

test('printer schema accepts supported connection, transport and language values', () => {
  const parsed = savePrinterConfigurationBodySchema.parse({
    printerConfigJson: {
      connectionType: 'windows',
      printerName: 'Elgin L42',
      transportMode: 'raw',
      printerLanguage: 'tspl',
      labelWidth: 100,
      labelHeight: 40,
      dpi: 203,
      copies: 1
    }
  });

  assert.equal(parsed.printerConfigJson.transportMode, 'raw');
  assert.equal(parsed.printerConfigJson.printerLanguage, 'TSPL');
});

test('print test accepts the normalized printerConfig contract without eventId in body', () => {
  const parsed = printTestBodySchema.parse({
    printerConfig: {
      connectionType: 'ip',
      transportMode: 'raw',
      printerLanguage: 'tspl',
      printerName: '',
      ip: '192.168.1.100',
      port: 9100,
      dpi: 203,
      labelWidth: 100,
      labelHeight: 40,
      copies: 1,
      speed: 4,
      density: 8,
      offsetX: 0,
      offsetY: 0,
      rotation: 0
    }
  });

  assert.equal(parsed.printerConfig.printerLanguage, 'tspl');
  assert.equal(parsed.printerConfig.speed, 4);
  assert.equal(parsed.eventId, undefined);
});

test('print test reports the nested IP field when IP + RAW is incomplete', () => {
  const result = printTestBodySchema.safeParse({
    printerConfig: {
      connectionType: 'ip',
      transportMode: 'raw',
      printerLanguage: 'tspl',
      ip: '',
      port: 9100
    }
  });

  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].path.join('.'), 'printerConfig.ip');
  assert.equal(result.error.issues[0].message, 'Informe o IP da impressora.');
});

test('IP provider rejects Windows driver transport before opening a socket', async () => {
  await assert.rejects(
    ipPrinterProvider.printTest({
      connectionType: 'ip',
      transportMode: 'windows-driver',
      ip: '127.0.0.1',
      port: 9100
    }),
    (error) => error.code === 'TOTEM_PRINTER_TRANSPORT_UNSUPPORTED'
  );
});
