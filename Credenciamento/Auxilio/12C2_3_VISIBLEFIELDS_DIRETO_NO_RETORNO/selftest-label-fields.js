const path = require('path');
const projectRoot = process.env.PROJECT_ROOT;
if (!projectRoot) throw new Error('PROJECT_ROOT ausente');
const backendRoot = path.join(projectRoot, 'backend');
const labelBuilderPath = path.join(backendRoot, 'src', 'saas', 'totem', 'labelBuilder.js');
delete require.cache[require.resolve(labelBuilderPath)];
const { buildLabelModel } = require(labelBuilderPath);

const NAME_ID = 'd3f4767a-6acc-472f-b90a-629bc19d25db';
const COMPANY_FORM_ID = '65148534-4080-4cee-8f4f-78c3381916f5';

const registrant = {
  publicId: 'selftest-12c2-3',
  dataJson: {
    fields: [
      { label: 'Nome completo', value: 'THIAGO LEMOS', fieldId: NAME_ID, fieldKey: 'nome_completo', fieldType: 'text' },
      { label: 'Empresa', value: 'UNIFARMA', fieldId: null, fieldKey: 'empresa', fieldType: null }
    ],
    normalized: {
      name: 'THIAGO LEMOS',
      nome_completo: 'THIAGO LEMOS',
      company: 'UNIFARMA',
      empresa: 'UNIFARMA'
    }
  },
  normalizedJson: {
    name: 'THIAGO LEMOS',
    nome_completo: 'THIAGO LEMOS',
    company: 'UNIFARMA',
    empresa: 'UNIFARMA'
  }
};

const event = { name: 'Regional NE 2026', addressJson: {}, contactJson: {} };
const totemSettings = {
  layoutJson: {},
  printerConfigJson: { labelWidth: 100, labelHeight: 40 },
  labelConfigJson: {
    fields: [
      {
        key: 'nome_completo', role: 'primary', label: 'Nome completo', order: 1,
        source: 'form', fieldId: NAME_ID, visible: true, dataType: 'text',
        optional: true, showLabel: false, labelPosition: 'above'
      },
      {
        key: 'texto', role: 'secondary', label: 'Empresa', order: 2,
        source: 'form', fieldId: COMPANY_FORM_ID, visible: true, dataType: 'short_text',
        optional: true, showLabel: false, labelPosition: 'above'
      }
    ],
    header: { showLogo: true, showEventName: false },
    printLayoutMode: 'FREE'
  }
};

const model = buildLabelModel({ registrant, event, totemSettings });
const fields = Array.isArray(model?.visibleFields) ? model.visibleFields : [];
console.log('SELFTEST_NAME=', model?.name || '');
console.log('SELFTEST_COMPANY=', model?.company || '');
console.log('SELFTEST_VISIBLE_FIELDS=', JSON.stringify(fields));

const nameField = fields.find((field) => String(field?.value || '').trim().toUpperCase() === 'THIAGO LEMOS');
const companyField = fields.find((field) => String(field?.value || '').trim().toUpperCase() === 'UNIFARMA');

if (!nameField) throw new Error('SELFTEST_FALHOU: visibleFields nao contem THIAGO LEMOS');
if (!companyField) throw new Error('SELFTEST_FALHOU: visibleFields nao contem UNIFARMA');
if (String(companyField?.fieldId || '') !== COMPANY_FORM_ID) {
  throw new Error('SELFTEST_FALHOU: Empresa nao preservou fieldId configurado do formulario');
}
if (String(companyField?.label || '').trim().toUpperCase() !== 'EMPRESA') {
  throw new Error('SELFTEST_FALHOU: campo UNIFARMA nao preservou label Empresa');
}
console.log('SELFTEST_NOME=OK');
console.log('SELFTEST_EMPRESA_UNIFARMA=OK');
console.log('SELFTEST_FIELDID_EMPRESA_PRESERVADO=OK');
console.log('SELFTEST_VISIBLEFIELDS_REPARADO=OK');
