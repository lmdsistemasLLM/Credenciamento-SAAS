const fs = require('fs');
const crypto = require('crypto');

const target = process.argv[2];
const expectedHash = String(process.argv[3] || '').toUpperCase();
if (!target || !expectedHash) {
  throw new Error('Uso: node patch-label-builder.js <labelBuilder.js> <hashEsperado>');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function scanMatchingBrace(source, braceStart) {
  let depth = 0;
  let state = 'code';
  let quote = '';
  let templateExprDepth = 0;

  for (let i = braceStart; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'line-comment') {
      if (ch === '\n') state = 'code';
      continue;
    }
    if (state === 'block-comment') {
      if (ch === '*' && next === '/') { state = 'code'; i += 1; }
      continue;
    }
    if (state === 'string') {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) { state = 'code'; quote = ''; }
      continue;
    }
    if (state === 'template') {
      if (ch === '\\') { i += 1; continue; }
      if (ch === '`' && templateExprDepth === 0) { state = 'code'; continue; }
      if (ch === '$' && next === '{') { templateExprDepth += 1; i += 1; continue; }
      if (ch === '}' && templateExprDepth > 0) { templateExprDepth -= 1; continue; }
      continue;
    }

    if (ch === '/' && next === '/') { state = 'line-comment'; i += 1; continue; }
    if (ch === '/' && next === '*') { state = 'block-comment'; i += 1; continue; }
    if (ch === '"' || ch === "'") { state = 'string'; quote = ch; continue; }
    if (ch === '`') { state = 'template'; templateExprDepth = 0; continue; }

    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingParen(source, parenStart) {
  let depth = 0;
  let state = 'code';
  let quote = '';
  for (let i = parenStart; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (state === 'line-comment') { if (ch === '\n') state = 'code'; continue; }
    if (state === 'block-comment') { if (ch === '*' && next === '/') { state = 'code'; i += 1; } continue; }
    if (state === 'string') { if (ch === '\\') { i += 1; continue; } if (ch === quote) { state = 'code'; quote = ''; } continue; }
    if (state === 'template') { if (ch === '\\') { i += 1; continue; } if (ch === '`') state = 'code'; continue; }
    if (ch === '/' && next === '/') { state = 'line-comment'; i += 1; continue; }
    if (ch === '/' && next === '*') { state = 'block-comment'; i += 1; continue; }
    if (ch === '"' || ch === "'") { state = 'string'; quote = ch; continue; }
    if (ch === '`') { state = 'template'; continue; }
    if (ch === '(') depth += 1;
    if (ch === ')') { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
}

function findFunctionRange(source, functionName) {
  const token = `function ${functionName}(`;
  const start = source.indexOf(token);
  if (start < 0) throw new Error(`FUNCAO_NAO_ENCONTRADA=${functionName}`);
  const parenStart = source.indexOf('(', start + (`function ${functionName}`).length);
  if (parenStart < 0) throw new Error(`ABERTURA_PARAMETROS_NAO_ENCONTRADA=${functionName}`);
  const parenEnd = findMatchingParen(source, parenStart);
  if (parenEnd < 0) throw new Error(`FECHAMENTO_PARAMETROS_NAO_ENCONTRADO=${functionName}`);
  const braceStart = source.indexOf('{', parenEnd + 1);
  if (braceStart < 0) throw new Error(`ABERTURA_FUNCAO_NAO_ENCONTRADA=${functionName}`);
  const braceEnd = scanMatchingBrace(source, braceStart);
  if (braceEnd < 0) throw new Error(`FECHAMENTO_FUNCAO_NAO_ENCONTRADO=${functionName}`);
  return { start, end: braceEnd + 1 };
}

function findFinalReturnObject(fnSource) {
  const regex = /\breturn\s*\{/g;
  let match = null;
  let current;
  while ((current = regex.exec(fnSource)) !== null) match = current;
  if (!match) throw new Error('RETURN_OBJETO_FINAL_BUILD_LABEL_MODEL_NAO_ENCONTRADO');
  const braceStart = fnSource.indexOf('{', match.index);
  const braceEnd = scanMatchingBrace(fnSource, braceStart);
  if (braceEnd < 0) throw new Error('FECHAMENTO_RETURN_OBJETO_BUILD_LABEL_MODEL_NAO_ENCONTRADO');
  return { returnStart: match.index, braceStart, braceEnd };
}

const originalBuffer = fs.readFileSync(target);
const actualHash = sha256(originalBuffer);
if (actualHash !== expectedHash) {
  throw new Error(`BASELINE_DIVERGIU labelBuilder.js esperado=${expectedHash} atual=${actualHash}`);
}

let source = originalBuffer.toString('utf8');
if (source.includes('12C2_3_DIRECT_VISIBLE_FIELDS_REPAIR')) {
  throw new Error('12C2.3 ja parece aplicado neste labelBuilder.js');
}

const range = findFunctionRange(source, 'buildLabelModel');
let fn = source.slice(range.start, range.end);

if (!fn.includes('configuredLabelFields')) {
  throw new Error('VARIAVEL_configuredLabelFields_NAO_ENCONTRADA_EM_BUILD_LABEL_MODEL');
}
if (!fn.includes('participantData')) {
  throw new Error('VARIAVEL_participantData_NAO_ENCONTRADA_EM_BUILD_LABEL_MODEL');
}

const ret = findFinalReturnObject(fn);

const bridge = `

  // 12C2_3_DIRECT_VISIBLE_FIELDS_REPAIR
  // Corrige campos selecionados para a etiqueta quando registros importados
  // nao possuem o fieldId atual do formulario. A correspondencia usa:
  // fieldId -> fieldKey/key -> label -> dados normalizados.
  const normalizeLabelAlias12C23 = (value) => String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const hasDisplayValue12C23 = (value) => toDisplayValue(value) !== '';

  const importedFields12C23 = Array.isArray(registrant?.dataJson?.fields)
    ? registrant.dataJson.fields.filter((field) => field && typeof field === 'object')
    : [];

  const normalizedSources12C23 = [
    registrant?.normalizedJson,
    registrant?.dataJson?.normalized,
    participantData?.registrationLabelData
  ].filter((source) => source && typeof source === 'object' && !Array.isArray(source));

  const getRawImportedValue12C23 = (field) => (
    field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue
  );

  const semanticAliases12C23 = (configuredField) => {
    const key = normalizeLabelAlias12C23(configuredField?.key || configuredField?.fieldKey);
    const label = normalizeLabelAlias12C23(configuredField?.label || configuredField?.title);
    const aliases = [key, label].filter(Boolean);
    const semantic = label || key;

    if (semantic === 'empresa' || semantic === 'company') aliases.push('empresa', 'company');
    if (semantic === 'cargo' || semantic === 'role' || semantic === 'funcao') aliases.push('cargo', 'role', 'funcao');
    if (semantic === 'nome' || semantic === 'nome_completo' || semantic === 'name') aliases.push('nome', 'nome_completo', 'name');
    if (semantic === 'telefone' || semantic === 'phone' || semantic === 'celular') aliases.push('telefone', 'phone', 'celular');
    if (semantic === 'email' || semantic === 'e_mail') aliases.push('email', 'e_mail');
    if (semantic === 'cpf') aliases.push('cpf', 'document', 'documento');
    if (semantic === 'cnpj') aliases.push('cnpj', 'document', 'documento');
    if (semantic === 'rg') aliases.push('rg');

    return [...new Set(aliases.filter(Boolean))];
  };

  const lookupNormalizedValue12C23 = (aliases) => {
    const wanted = new Set(aliases.map(normalizeLabelAlias12C23).filter(Boolean));
    for (const source of normalizedSources12C23) {
      for (const [key, rawValue] of Object.entries(source)) {
        if (!wanted.has(normalizeLabelAlias12C23(key))) continue;
        const value = toDisplayValue(rawValue);
        if (value) return value;
      }
    }
    return '';
  };

  const resolveFieldValue12C23 = (configuredField) => {
    const configuredId = String(configuredField?.fieldId || configuredField?.id || '').trim();
    const configuredKey = normalizeLabelAlias12C23(configuredField?.key || configuredField?.fieldKey);
    const configuredLabel = normalizeLabelAlias12C23(configuredField?.label || configuredField?.title);

    let match = null;

    if (configuredId) {
      match = importedFields12C23.find((field) => (
        String(field?.fieldId || field?.id || '').trim() === configuredId
        && hasDisplayValue12C23(getRawImportedValue12C23(field))
      ));
    }

    if (!match && configuredKey) {
      match = importedFields12C23.find((field) => (
        normalizeLabelAlias12C23(field?.fieldKey || field?.key || field?.name) === configuredKey
        && hasDisplayValue12C23(getRawImportedValue12C23(field))
      ));
    }

    if (!match && configuredLabel) {
      match = importedFields12C23.find((field) => (
        normalizeLabelAlias12C23(field?.label || field?.title) === configuredLabel
        && hasDisplayValue12C23(getRawImportedValue12C23(field))
      ));
    }

    if (match) {
      const value = toDisplayValue(getRawImportedValue12C23(match));
      if (value) return value;
    }

    return lookupNormalizedValue12C23(semanticAliases12C23(configuredField));
  };

  const baseVisibleFields12C23 = resolveConfiguredLabelFields({
    fieldConfig: configuredLabelFields,
    participantData,
    formFields: extractAvailableFormFields(registrant?.form)
  });

  const visibleByIdentity12C23 = (configuredField) => {
    const configuredId = String(configuredField?.fieldId || configuredField?.id || '').trim();
    const configuredKey = normalizeLabelAlias12C23(configuredField?.key || configuredField?.fieldKey);
    const configuredLabel = normalizeLabelAlias12C23(configuredField?.label || configuredField?.title);

    return (Array.isArray(baseVisibleFields12C23) ? baseVisibleFields12C23 : []).find((field) => {
      const fieldId = String(field?.fieldId || field?.id || '').trim();
      const fieldKey = normalizeLabelAlias12C23(field?.key || field?.fieldKey);
      const fieldLabel = normalizeLabelAlias12C23(field?.label || field?.title);
      if (configuredId && fieldId && configuredId === fieldId) return true;
      if (configuredKey && fieldKey && configuredKey === fieldKey) return true;
      if (configuredLabel && fieldLabel && configuredLabel === fieldLabel) return true;
      return false;
    }) || null;
  };

  const repairedVisibleFields12C23 = configuredLabelFields
    .filter((field) => field && typeof field === 'object')
    .filter((field) => field.visible !== false && field.role !== 'hidden')
    .sort((left, right) => Number(left?.order ?? 0) - Number(right?.order ?? 0))
    .map((configuredField, index) => {
      const existing = visibleByIdentity12C23(configuredField);
      const existingValue = existing && hasDisplayValue12C23(existing?.value)
        ? toDisplayValue(existing.value)
        : '';
      const value = existingValue || resolveFieldValue12C23(configuredField);
      if (!value) return null;

      return {
        ...(existing || {}),
        ...configuredField,
        fieldId: configuredField.fieldId || configuredField.id || existing?.fieldId || '',
        key: configuredField.key || configuredField.fieldKey || existing?.key || '',
        label: configuredField.label || configuredField.title || existing?.label || '',
        value,
        dataType: configuredField.dataType || configuredField.type || existing?.dataType || 'text',
        role: configuredField.role || existing?.role || (index === 0 ? 'primary' : 'secondary'),
        order: Number(configuredField.order ?? existing?.order ?? index),
        visible: true,
        showLabel: configuredField.showLabel ?? existing?.showLabel ?? true,
        labelPosition: configuredField.labelPosition || existing?.labelPosition || 'above'
      };
    })
    .filter(Boolean);
`;

// Insere o reparo imediatamente antes do return final.
fn = fn.slice(0, ret.returnStart) + bridge + fn.slice(ret.returnStart);

// Como a insercao desloca os indices do objeto retornado, localizamos novamente.
const retAfter = findFinalReturnObject(fn);
// Adiciona visibleFields como ULTIMA propriedade do objeto retornado, garantindo
// que ela prevaleca mesmo se houver outra propriedade visibleFields antes.
fn = fn.slice(0, retAfter.braceEnd) + `,\n    visibleFields: repairedVisibleFields12C23\n  ` + fn.slice(retAfter.braceEnd);

source = source.slice(0, range.start) + fn + source.slice(range.end);
fs.writeFileSync(target, source, 'utf8');

const newBuffer = fs.readFileSync(target);
const newHash = sha256(newBuffer);
if (newHash === actualHash) throw new Error('PATCH_NAO_ALTEROU_ARQUIVO');
const newText = newBuffer.toString('utf8');
if (!newText.includes('12C2_3_DIRECT_VISIBLE_FIELDS_REPAIR')) throw new Error('MARCADOR_PATCH_NAO_ENCONTRADO');
if (!newText.includes('visibleFields: repairedVisibleFields12C23')) throw new Error('OVERRIDE_VISIBLEFIELDS_NAO_ENCONTRADO');

console.log('PATCH_APLICADO=OK');
console.log(`LABEL_BUILDER_HASH_ANTES=${actualHash}`);
console.log(`LABEL_BUILDER_HASH_DEPOIS=${newHash}`);
console.log('VISIBLEFIELDS_OVERRIDE=INSTALADO');
