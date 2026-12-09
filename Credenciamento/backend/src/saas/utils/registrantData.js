const { chaveDocumento } = require('../../shared/documents/documento');

const DOCUMENT_ALIASES = ['cpf', 'cnpj', 'documento', 'document', 'cpf_cnpj', 'cpf cnpj'];
const CPF_ALIASES = ['cpf'];
const CNPJ_ALIASES = ['cnpj'];
const NAME_ALIASES = ['nome completo', 'nome', 'name', 'full name'];
const PHONE_ALIASES = ['telefone', 'celular', 'whatsapp', 'phone'];
const EMAIL_ALIASES = ['email', 'e-mail'];
const COMPANY_ALIASES = ['empresa', 'company', 'organizacao', 'organizacao responsavel'];
const CITY_ALIASES = ['cidade', 'city', 'municipio'];
const STATE_ALIASES = ['estado', 'uf', 'state'];
const ROLE_ALIASES = ['cargo', 'funcao', 'role'];
const STRUCTURAL_FIELD_TYPES = new Set(['section', 'title', 'subtitle', 'separator']);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeString(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

// CPF/CNPJ de participante: mantem as letras do CNPJ alfanumerico e, para o
// resto, so os digitos (mesmo formato gravado antes do CNPJ com letras).
function normalizeDocumentKey(value) {
  return chaveDocumento(value);
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeFormItems(structureJson) {
  if (Array.isArray(structureJson)) {
    return structureJson.filter(Boolean);
  }

  if (structureJson && typeof structureJson === 'object' && Array.isArray(structureJson.items)) {
    return structureJson.items.filter(Boolean);
  }

  return [];
}

function extractRawRegistrantData(dataJson) {
  if (Array.isArray(dataJson?.fields)) {
    return dataJson.fields.reduce((accumulator, field) => {
      const fieldKey = field?.fieldKey || field?.key;

      if (!fieldKey) {
        return accumulator;
      }

      accumulator[fieldKey] = field?.value ?? null;
      return accumulator;
    }, {});
  }

  if (isPlainObject(dataJson)) {
    return Object.fromEntries(
      Object.entries(dataJson).filter(([key]) => key !== 'fields' && key !== 'normalized')
    );
  }

  return {};
}

function humanizeFieldKey(key) {
  const safeKey = String(key || '').trim();

  if (!safeKey) {
    return 'Campo';
  }

  return safeKey
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (letter) => letter.toUpperCase());
}

function sanitizeStoredValue(value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeStoredValue(entry)).filter((entry) => entry !== null);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, nestedValue]) => [key, sanitizeStoredValue(nestedValue)])
        .filter(([, nestedValue]) => nestedValue !== null)
    );
  }

  return String(value).trim() || null;
}

function normalizeFieldValue(type, value, fieldKey = '', numericOnly = false) {
  const sanitizedValue = sanitizeStoredValue(value);

  if (
    sanitizedValue === null
    || sanitizedValue === ''
    || (Array.isArray(sanitizedValue) && !sanitizedValue.length)
  ) {
    return null;
  }

  if (Array.isArray(sanitizedValue)) {
    const normalizedArray = sanitizedValue
      .map((entry) => normalizeFieldValue(type, entry, fieldKey, numericOnly))
      .filter((entry) => entry !== null);

    return normalizedArray.length ? normalizedArray : null;
  }

  if (isPlainObject(sanitizedValue)) {
    return sanitizedValue;
  }

  const normalizedType = normalizeString(type);
  const normalizedKey = normalizeString(fieldKey);
  const stringValue = String(sanitizedValue).trim();

  if (!stringValue) {
    return null;
  }

  if (['cpf', 'cnpj', 'document', 'documento', 'cpf_cnpj'].includes(normalizedType)
    || DOCUMENT_ALIASES.includes(normalizedKey)) {
    return normalizeDocumentKey(stringValue) || null;
  }

  if (numericOnly === true) {
    return normalizeDigits(stringValue) || null;
  }

  if (['phone', 'telefone', 'celular', 'whatsapp', 'cep'].includes(normalizedType)
    || PHONE_ALIASES.includes(normalizedKey)
    || normalizedKey === 'cep') {
    return normalizeDigits(stringValue) || null;
  }

  if (normalizedType === 'email' || EMAIL_ALIASES.includes(normalizedKey)) {
    return normalizeEmail(stringValue) || null;
  }

  return stringValue;
}

function buildRegistrantEntries({ dataJson, form }) {
  const structuredFields = Array.isArray(dataJson?.fields) ? dataJson.fields.filter(Boolean) : null;
  const formItems = normalizeFormItems(form?.structureJson);

  if (structuredFields) {
    return structuredFields.map((field) => ({
      fieldId: field?.fieldId || field?.id || null,
      key: field?.fieldKey || field?.key || '',
      label: field?.label || field?.title || field?.fieldKey || field?.key || 'Campo',
      type: field?.fieldType || field?.type || null,
      value: field?.value
    }));
  }

  const safeData = extractRawRegistrantData(dataJson);

  return Object.entries(safeData)
    .filter(([key]) => key !== 'fields' && key !== 'normalized')
    .map(([key, value]) => {
      const field = formItems.find((item) => item?.name === key) || null;

      return {
        fieldId: field?.id || null,
        key,
        label: field?.label || field?.title || humanizeFieldKey(key),
        type: field?.type || null,
        value
      };
    });
}

function findEntryByAliases(entries, aliases = []) {
  const normalizedAliases = aliases.map((alias) => normalizeString(alias));

  return entries.find((entry) => {
    const key = normalizeString(entry.key);
    const label = normalizeString(entry.label);

    return normalizedAliases.includes(key) || normalizedAliases.includes(label);
  }) || null;
}

function findEntryByTypes(entries, types = []) {
  const normalizedTypes = types.map((type) => normalizeString(type));

  return entries.find((entry) => normalizedTypes.includes(normalizeString(entry.type))) || null;
}

function getEntryValue(entry) {
  if (!entry || entry.value === undefined || entry.value === null) {
    return '';
  }

  return String(entry.value).trim();
}

function detectDocumentType(documentValue = '', entryType = '') {
  const normalizedType = normalizeString(entryType);

  if (normalizedType === 'cpf' || normalizedType === 'cnpj') {
    return normalizedType;
  }

  const digits = normalizeDocumentKey(documentValue);

  if (digits.length === 11) return 'cpf';
  if (digits.length === 14) return 'cnpj';
  return 'document';
}

function extractRegistrantIdentity({ dataJson, form, normalizedJson = null }) {
  const entries = buildRegistrantEntries({ dataJson, form });
  const cpfEntry = findEntryByTypes(entries, ['cpf'])
    || findEntryByAliases(entries, CPF_ALIASES);
  const cnpjEntry = findEntryByTypes(entries, ['cnpj'])
    || findEntryByAliases(entries, CNPJ_ALIASES);
  const documentEntry = findEntryByTypes(entries, ['cpf', 'cnpj'])
    || findEntryByAliases(entries, DOCUMENT_ALIASES);
  const nameEntry = findEntryByAliases(entries, NAME_ALIASES)
    || findEntryByTypes(entries, ['text', 'short_text']);
  const phoneEntry = findEntryByTypes(entries, ['phone'])
    || findEntryByAliases(entries, PHONE_ALIASES);
  const emailEntry = findEntryByTypes(entries, ['email'])
    || findEntryByAliases(entries, EMAIL_ALIASES);
  const companyEntry = findEntryByAliases(entries, COMPANY_ALIASES)
    || findEntryByTypes(entries, ['company']);
  const cityEntry = findEntryByAliases(entries, CITY_ALIASES)
    || findEntryByTypes(entries, ['city']);
  const stateEntry = findEntryByAliases(entries, STATE_ALIASES)
    || findEntryByTypes(entries, ['state']);
  const roleEntry = findEntryByAliases(entries, ROLE_ALIASES)
    || findEntryByTypes(entries, ['role']);
  const safeNormalized = isPlainObject(normalizedJson)
    ? normalizedJson
    : (isPlainObject(dataJson?.normalized) ? dataJson.normalized : {});

  const document = getEntryValue(documentEntry) || String(safeNormalized.document || '').trim();
  const participantName = getEntryValue(nameEntry) || String(safeNormalized.name || '').trim();
  const phone = getEntryValue(phoneEntry) || String(safeNormalized.phone || '').trim();
  const email = getEntryValue(emailEntry) || String(safeNormalized.email || '').trim();
  const company = getEntryValue(companyEntry) || String(safeNormalized.company || '').trim();
  const city = getEntryValue(cityEntry) || String(safeNormalized.city || '').trim();
  const state = getEntryValue(stateEntry) || String(safeNormalized.state || '').trim();
  const role = getEntryValue(roleEntry) || String(safeNormalized.role || '').trim();
  const cpf = normalizeDigits(getEntryValue(cpfEntry) || String(safeNormalized.cpf || '').trim());
  const cnpj = normalizeDocumentKey(getEntryValue(cnpjEntry) || String(safeNormalized.cnpj || '').trim());

  return {
    entries,
    participantName,
    document,
    documentDigits: normalizeDocumentKey(document),
    documentType: detectDocumentType(document, documentEntry?.type || ''),
    cpf,
    cnpj,
    phone,
    email,
    company,
    city,
    state,
    role
  };
}

function buildRegistrantStorage({ rawData, form }) {
  const safeRawData = extractRawRegistrantData(rawData);
  const formItems = normalizeFormItems(form?.structureJson)
    .filter((item) => item?.name && !STRUCTURAL_FIELD_TYPES.has(item.type));
  const formFieldMap = new Map(formItems.map((item) => [item.name, item]));
  const consumedKeys = new Set();
  const fields = [];

  formItems.forEach((item) => {
    if (!Object.prototype.hasOwnProperty.call(safeRawData, item.name)) {
      return;
    }

    consumedKeys.add(item.name);

    fields.push({
      fieldId: item.id || null,
      fieldKey: item.name,
      fieldType: item.type || null,
      numericOnly: item.numericOnly === true,
      label: item.label || item.title || humanizeFieldKey(item.name),
      value: sanitizeStoredValue(safeRawData[item.name])
    });
  });

  Object.entries(safeRawData).forEach(([key, value]) => {
    if (consumedKeys.has(key) || key === 'fields' || key === 'normalized') {
      return;
    }

    const field = formFieldMap.get(key) || null;

    fields.push({
      fieldId: field?.id || null,
      fieldKey: key,
      fieldType: field?.type || null,
      numericOnly: field?.numericOnly === true,
      label: field?.label || field?.title || humanizeFieldKey(key),
      value: sanitizeStoredValue(value)
    });
  });

  const normalized = fields.reduce((accumulator, field) => {
    const normalizedValue = normalizeFieldValue(
      field.fieldType,
      field.value,
      field.fieldKey,
      field.numericOnly === true
    );

    if (
      normalizedValue === null
      || normalizedValue === ''
      || (Array.isArray(normalizedValue) && !normalizedValue.length)
    ) {
      return accumulator;
    }

    accumulator[field.fieldKey] = normalizedValue;
    return accumulator;
  }, {});

  const structuredData = {
    fields,
    normalized
  };
  const identity = extractRegistrantIdentity({
    dataJson: structuredData,
    form,
    normalizedJson: normalized
  });
  const resolvedDocument = identity.documentDigits || identity.document || null;
  const resolvedPhone = normalizeDigits(identity.phone) || null;
  const resolvedEmail = identity.email ? normalizeEmail(identity.email) : null;
  const resolvedName = identity.participantName || null;
  const resolvedCompany = identity.company || null;
  const resolvedCity = identity.city || null;
  const resolvedState = identity.state || null;
  const resolvedDocumentType = identity.documentType ? identity.documentType.toUpperCase() : null;
  const resolvedCpf = identity.cpf || (resolvedDocumentType === 'CPF' ? resolvedDocument : null);
  const resolvedCnpj = identity.cnpj || (resolvedDocumentType === 'CNPJ' ? resolvedDocument : null);

  if (resolvedName) normalized.name = resolvedName;
  if (resolvedDocument) normalized.document = resolvedDocument;
  if (resolvedDocumentType) normalized.document_type = resolvedDocumentType;
  if (resolvedCpf) normalized.cpf = resolvedCpf;
  if (resolvedCnpj) normalized.cnpj = resolvedCnpj;
  if (resolvedPhone) normalized.phone = resolvedPhone;
  if (resolvedEmail) normalized.email = resolvedEmail;
  if (resolvedCompany) normalized.company = resolvedCompany;
  if (resolvedCity) normalized.city = resolvedCity;
  if (resolvedState) normalized.state = resolvedState;
  if (identity.role) normalized.role = identity.role;

  structuredData.normalized = normalized;

  return {
    dataJson: structuredData,
    normalizedJson: normalized,
    entries: identity.entries,
    participantName: resolvedName,
    document: resolvedDocument,
    documentDisplay: identity.document || null,
    documentDigits: identity.documentDigits || null,
    documentType: resolvedDocumentType,
    cpf: resolvedCpf,
    cnpj: resolvedCnpj,
    phone: resolvedPhone,
    phoneDisplay: identity.phone || null,
    email: resolvedEmail,
    company: resolvedCompany,
    city: resolvedCity,
    state: resolvedState,
    role: identity.role || null
  };
}

function buildCheckinQrPayload({
  tenantPublicId,
  eventPublicId,
  document,
  token,
  participantPublicId = null
}) {
  return {
    type: 'checkin',
    tenantId: tenantPublicId || null,
    eventId: eventPublicId || null,
    document: document || null,
    token: token || null,
    participantId: participantPublicId || null
  };
}

module.exports = {
  DOCUMENT_ALIASES,
  CPF_ALIASES,
  CNPJ_ALIASES,
  NAME_ALIASES,
  PHONE_ALIASES,
  EMAIL_ALIASES,
  STATE_ALIASES,
  normalizeString,
  normalizeDigits,
  normalizeDocumentKey,
  normalizeEmail,
  normalizeFormItems,
  extractRawRegistrantData,
  buildRegistrantEntries,
  findEntryByAliases,
  findEntryByTypes,
  extractRegistrantIdentity,
  buildRegistrantStorage,
  buildCheckinQrPayload
};
