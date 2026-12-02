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

function findFunctionRange(source, functionName) {
  const token = `function ${functionName}(`;
  const start = source.indexOf(token);
  if (start < 0) throw new Error(`FUNCAO_NAO_ENCONTRADA=${functionName}`);
  const braceStart = source.indexOf('{', start);
  if (braceStart < 0) throw new Error(`ABERTURA_FUNCAO_NAO_ENCONTRADA=${functionName}`);

  let depth = 0;
  let state = 'code';
  let quote = '';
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
      if (ch === '`') { state = 'code'; }
      continue;
    }

    if (ch === '/' && next === '/') { state = 'line-comment'; i += 1; continue; }
    if (ch === '/' && next === '*') { state = 'block-comment'; i += 1; continue; }
    if (ch === '"' || ch === "'") { state = 'string'; quote = ch; continue; }
    if (ch === '`') { state = 'template'; continue; }

    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) return { start, end: i + 1 };
    }
  }
  throw new Error(`FECHAMENTO_FUNCAO_NAO_ENCONTRADO=${functionName}`);
}

const originalBuffer = fs.readFileSync(target);
const actualHash = sha256(originalBuffer);
if (actualHash !== expectedHash) {
  throw new Error(`BASELINE_DIVERGIU labelBuilder.js esperado=${expectedHash} atual=${actualHash}`);
}

let source = originalBuffer.toString('utf8');
if (source.includes('12C2_2_VISIBLE_FIELDS_IMPORT_FALLBACK')) {
  throw new Error('12C2.2 ja parece aplicado neste labelBuilder.js');
}

const range = findFunctionRange(source, 'buildLabelModel');
let fn = source.slice(range.start, range.end);

const visibleDeclaration = /\bconst\s+visibleFields\s*=/;
if (!visibleDeclaration.test(fn)) {
  throw new Error('DECLARACAO_CONST_VISIBLEFIELDS_NAO_ENCONTRADA_EM_BUILD_LABEL_MODEL');
}
fn = fn.replace(visibleDeclaration, 'let visibleFields =');

const returnMatches = [...fn.matchAll(/\n\s{2}return\s+\{/g)];
if (!returnMatches.length) {
  throw new Error('RETURN_FINAL_BUILD_LABEL_MODEL_NAO_ENCONTRADO');
}
const returnIndex = returnMatches[returnMatches.length - 1].index;

const bridge = `

  // 12C2_2_VISIBLE_FIELDS_IMPORT_FALLBACK
  // Registros importados podem nao carregar o fieldId atual do formulario.
  // Depois da resolucao normal, reparamos APENAS os campos configurados que
  // ficaram sem valor, procurando por fieldId, fieldKey e label.
  const normalizeImportedLabelAlias = (value) => String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const importedLabelEntries = Array.isArray(registrant?.dataJson?.fields)
    ? registrant.dataJson.fields.filter((field) => field && typeof field === 'object')
    : [];

  const importedNormalizedSources = [
    registrant?.normalizedJson,
    registrant?.dataJson?.normalized
  ].filter((source) => source && typeof source === 'object' && !Array.isArray(source));

  const readImportedDisplayValue = (field) => toDisplayValue(
    field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue
  );

  const hasImportedDisplayValue = (value) => {
    const displayValue = toDisplayValue(value);
    return displayValue !== '';
  };

  const lookupNormalizedObjectValue = (aliases) => {
    const normalizedAliases = new Set(
      aliases
        .map(normalizeImportedLabelAlias)
        .filter(Boolean)
    );
    for (const source of importedNormalizedSources) {
      for (const [key, value] of Object.entries(source)) {
        if (!normalizedAliases.has(normalizeImportedLabelAlias(key))) continue;
        const displayValue = toDisplayValue(value);
        if (displayValue) return displayValue;
      }
    }
    return '';
  };

  const semanticAliasesForConfiguredField = (configuredField) => {
    const key = normalizeImportedLabelAlias(configuredField?.key || configuredField?.fieldKey);
    const label = normalizeImportedLabelAlias(configuredField?.label || configuredField?.title);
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

  const resolveImportedFallbackValue = (configuredField) => {
    const configuredId = String(configuredField?.fieldId || configuredField?.id || '').trim();
    const configuredKey = normalizeImportedLabelAlias(configuredField?.key || configuredField?.fieldKey);
    const configuredLabel = normalizeImportedLabelAlias(configuredField?.label || configuredField?.title);

    let match = null;
    if (configuredId) {
      match = importedLabelEntries.find((field) => (
        String(field?.fieldId || field?.id || '').trim() === configuredId
        && hasImportedDisplayValue(field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue)
      ));
    }

    if (!match && configuredKey) {
      match = importedLabelEntries.find((field) => {
        const importedKey = normalizeImportedLabelAlias(field?.fieldKey || field?.key || field?.name);
        return importedKey === configuredKey
          && hasImportedDisplayValue(field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue);
      });
    }

    if (!match && configuredLabel) {
      match = importedLabelEntries.find((field) => {
        const importedLabel = normalizeImportedLabelAlias(field?.label || field?.title);
        return importedLabel === configuredLabel
          && hasImportedDisplayValue(field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue);
      });
    }

    if (match) {
      const displayValue = readImportedDisplayValue(match);
      if (displayValue) return displayValue;
    }

    return lookupNormalizedObjectValue(semanticAliasesForConfiguredField(configuredField));
  };

  const configuredVisibleFields12C2 = configuredLabelFields
    .filter((field) => field && typeof field === 'object')
    .filter((field) => field.visible !== false && field.role !== 'hidden')
    .sort((left, right) => Number(left?.order || 0) - Number(right?.order || 0));

  if (configuredVisibleFields12C2.length) {
    const currentVisibleFields = Array.isArray(visibleFields) ? visibleFields : [];

    const matchExistingVisibleField = (configuredField) => {
      const configuredId = String(configuredField?.fieldId || configuredField?.id || '').trim();
      const configuredKey = normalizeImportedLabelAlias(configuredField?.key || configuredField?.fieldKey);
      const configuredLabel = normalizeImportedLabelAlias(configuredField?.label || configuredField?.title);

      return currentVisibleFields.find((field) => {
        const fieldId = String(field?.fieldId || field?.id || '').trim();
        const fieldKey = normalizeImportedLabelAlias(field?.key || field?.fieldKey);
        const fieldLabel = normalizeImportedLabelAlias(field?.label || field?.title);
        if (configuredId && fieldId && configuredId === fieldId) return true;
        if (configuredKey && fieldKey && configuredKey === fieldKey) return true;
        if (configuredLabel && fieldLabel && configuredLabel === fieldLabel) return true;
        return false;
      });
    };

    const repairedVisibleFields = configuredVisibleFields12C2
      .map((configuredField, index) => {
        const existingField = matchExistingVisibleField(configuredField);
        if (existingField && hasImportedDisplayValue(existingField.value)) {
          return existingField;
        }

        const fallbackValue = resolveImportedFallbackValue(configuredField);
        if (!fallbackValue) return null;

        return {
          ...(existingField || {}),
          fieldId: configuredField.fieldId || configuredField.id || existingField?.fieldId || '',
          key: configuredField.key || configuredField.fieldKey || existingField?.key || '',
          label: configuredField.label || configuredField.title || existingField?.label || '',
          value: fallbackValue,
          dataType: configuredField.dataType || configuredField.type || existingField?.dataType || 'text',
          role: configuredField.role || existingField?.role || (index === 0 ? 'primary' : 'secondary'),
          order: Number(configuredField.order ?? existingField?.order ?? index),
          showLabel: configuredField.showLabel ?? existingField?.showLabel ?? true,
          labelPosition: configuredField.labelPosition || existingField?.labelPosition || 'above'
        };
      })
      .filter(Boolean);

    if (repairedVisibleFields.length) {
      visibleFields = repairedVisibleFields;
    }
  }
`;

fn = fn.slice(0, returnIndex) + bridge + fn.slice(returnIndex);
source = source.slice(0, range.start) + fn + source.slice(range.end);

fs.writeFileSync(target, source, 'utf8');
const newBuffer = fs.readFileSync(target);
const newHash = sha256(newBuffer);
if (newHash === actualHash) {
  throw new Error('PATCH_NAO_ALTEROU_ARQUIVO');
}
if (!newBuffer.toString('utf8').includes('12C2_2_VISIBLE_FIELDS_IMPORT_FALLBACK')) {
  throw new Error('MARCADOR_PATCH_NAO_ENCONTRADO_APOS_GRAVACAO');
}

console.log('PATCH_APLICADO=OK');
console.log(`LABEL_BUILDER_HASH_ANTES=${actualHash}`);
console.log(`LABEL_BUILDER_HASH_DEPOIS=${newHash}`);
console.log('VISIBLE_FIELDS_FALLBACK=INSTALADO');
