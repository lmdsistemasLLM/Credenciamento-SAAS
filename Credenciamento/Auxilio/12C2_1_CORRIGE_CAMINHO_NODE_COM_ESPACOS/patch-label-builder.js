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

const originalBuffer = fs.readFileSync(target);
const actualHash = sha256(originalBuffer);
if (actualHash !== expectedHash) {
  throw new Error(`BASELINE_DIVERGIU labelBuilder.js esperado=${expectedHash} atual=${actualHash}`);
}

let source = originalBuffer.toString('utf8');
if (source.includes('12C2_IMPORTED_FIELD_BRIDGE')) {
  throw new Error('12C2 ja parece aplicado neste labelBuilder.js');
}

const marker = /(^\s*const registrationLabelData\s*=\s*\{[\s\S]*?^\s*\};)(\r?\n\s*const eventLabelData\s*=)/m;
const matches = source.match(marker);
if (!matches) {
  throw new Error('ANCHOR_REGISTRATION_LABEL_DATA_NAO_ENCONTRADO');
}

const bridge = `

    // 12C2_IMPORTED_FIELD_BRIDGE
    // Importacoes por Excel podem trazer fieldKey/label, mas nao o fieldId atual do formulario.
    // Ligamos o valor importado ao campo configurado da etiqueta por ID, chave e label,
    // preservando compatibilidade com registros antigos e campos personalizados.
    const normalizeImportedFieldAlias = (value) => String(value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const importedLabelFields = Array.isArray(registrant?.dataJson?.fields)
      ? registrant.dataJson.fields.filter((field) => field && typeof field === 'object')
      : [];

    const readImportedFieldValue = (field) => {
      const rawValue = field?.value ?? field?.answer ?? field?.currentValue ?? field?.defaultValue;
      return toDisplayValue(rawValue);
    };

    const importedFieldAliases = (field) => [
      field?.fieldId,
      field?.fieldKey,
      field?.key,
      field?.name,
      field?.label,
      field?.title
    ]
      .map((value) => String(value || '').trim())
      .filter(Boolean);

    importedLabelFields.forEach((field) => {
      const displayValue = readImportedFieldValue(field);
      if (!displayValue) return;

      importedFieldAliases(field).forEach((alias) => {
        if (!Object.prototype.hasOwnProperty.call(registrationLabelData, alias)) {
          registrationLabelData[alias] = displayValue;
        }
        const normalizedAlias = normalizeImportedFieldAlias(alias);
        if (normalizedAlias && !Object.prototype.hasOwnProperty.call(registrationLabelData, normalizedAlias)) {
          registrationLabelData[normalizedAlias] = displayValue;
        }
      });
    });

    configuredLabelFields.forEach((configuredField) => {
      if (!configuredField || typeof configuredField !== 'object') return;

      const configuredId = String(configuredField.fieldId || configuredField.id || '').trim();
      const configuredKey = String(configuredField.key || configuredField.fieldKey || '').trim();
      const configuredLabel = String(configuredField.label || configuredField.title || '').trim();
      const normalizedConfiguredKey = normalizeImportedFieldAlias(configuredKey);
      const normalizedConfiguredLabel = normalizeImportedFieldAlias(configuredLabel);

      const importedMatch = importedLabelFields.find((field) => {
        const importedId = String(field?.fieldId || field?.id || '').trim();
        const importedKey = normalizeImportedFieldAlias(field?.fieldKey || field?.key || field?.name);
        const importedLabel = normalizeImportedFieldAlias(field?.label || field?.title);

        if (configuredId && importedId && configuredId === importedId) return true;
        if (normalizedConfiguredKey && importedKey && normalizedConfiguredKey === importedKey) return true;
        if (normalizedConfiguredLabel && importedLabel && normalizedConfiguredLabel === importedLabel) return true;
        return false;
      });

      if (!importedMatch) return;
      const displayValue = readImportedFieldValue(importedMatch);
      if (!displayValue) return;

      [configuredId, configuredKey, configuredLabel]
        .map((value) => String(value || '').trim())
        .filter(Boolean)
        .forEach((alias) => {
          registrationLabelData[alias] = displayValue;
          const normalizedAlias = normalizeImportedFieldAlias(alias);
          if (normalizedAlias) registrationLabelData[normalizedAlias] = displayValue;
        });
    });

    if (company) {
      if (!registrationLabelData.company) registrationLabelData.company = toDisplayValue(company);
      if (!registrationLabelData.empresa) registrationLabelData.empresa = toDisplayValue(company);
    }
    if (role) {
      if (!registrationLabelData.role) registrationLabelData.role = toDisplayValue(role);
      if (!registrationLabelData.cargo) registrationLabelData.cargo = toDisplayValue(role);
    }
`;

source = source.replace(marker, `$1${bridge}$2`);
fs.writeFileSync(target, source, 'utf8');
const newHash = sha256(fs.readFileSync(target));
console.log(`PATCH_APLICADO=OK`);
console.log(`LABEL_BUILDER_HASH_ANTES=${actualHash}`);
console.log(`LABEL_BUILDER_HASH_DEPOIS=${newHash}`);
