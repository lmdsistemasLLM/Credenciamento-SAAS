const {
  buildRegistrantEntries,
  extractRegistrantIdentity
} = require('../utils/registrantData');
const { buildQrBitmap, BITMAP_MODE } = require('./qrBitmap');
const FIELD_ROLES = new Set(['primary', 'secondary', 'metadata', 'hidden']);
const LABEL_POSITIONS = new Set(['above', 'inline']);

function normalizeWhatsappNumber(phoneValue, defaultCountryCode = '55') {
  const countryCode = String(defaultCountryCode || '55').replace(/\D/g, '') || '55';
  let digits = String(phoneValue || '').replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (countryCode !== '55') {
    return digits.startsWith(countryCode) ? digits : `${countryCode}${digits}`;
  }
  if (digits.startsWith('55') && [12, 13].includes(digits.length)) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && [13, 14].includes(digits.length)) {
    digits = digits.slice(3);
  } else if (digits.startsWith('0') && [11, 12].includes(digits.length)) {
    digits = digits.slice(1);
  }

  const validBrazilianNumber = (
    (/^[1-9]\d[2-9]\d{7}$/).test(digits)
    || (/^[1-9]\d9\d{8}$/).test(digits)
  );
  if (!validBrazilianNumber) {
    return '';
  }

  return `55${digits}`;
}

function buildWhatsAppUrl(phoneValue, defaultCountryCode = '55') {
  const digits = normalizeWhatsappNumber(phoneValue, defaultCountryCode);
  return digits ? `https://wa.me/${digits}` : '';
}

function maskWhatsappNumber(value) {
  const digits = String(value || '');
  if (digits.length < 6) return '';
  return `${digits.slice(0, 4)}${'*'.repeat(Math.max(0, digits.length - 7))}${digits.slice(-3)}`;
}

function resolveWhatsappQr({
  qrConfig,
  participantData,
  formFields = []
}) {
  const automaticPhoneField = !qrConfig?.phoneFieldId && !qrConfig?.phoneFieldKey
    ? formFields.find((field) => String(field?.dataType || '').toLowerCase() === 'phone')
    : null;
  const sourceFieldId = String(qrConfig?.phoneFieldId || automaticPhoneField?.fieldId || '').trim();
  const sourceFieldKey = String(qrConfig?.phoneFieldKey || automaticPhoneField?.key || '').trim();
  const countryCode = String(qrConfig?.defaultCountryCode || '55').replace(/\D/g, '') || '55';
  const participantIndex = buildParticipantFieldIndex(participantData);
  const sourceEntry = (
    sourceFieldId && participantIndex.get(normalizeFieldLookupKey(sourceFieldId))
  ) || (
    sourceFieldKey && participantIndex.get(normalizeFieldLookupKey(sourceFieldKey))
  ) || null;
  const normalizedNumber = normalizeWhatsappNumber(sourceEntry?.value, countryCode);
  const url = normalizedNumber ? `https://wa.me/${normalizedNumber}` : '';

  console.info('[WHATSAPP_QR_RESOLUTION]', {
    sourceFieldId: sourceFieldId || null,
    sourceFieldKey: sourceFieldKey || null,
    phoneFound: Boolean(sourceEntry && hasFieldValue(sourceEntry.value)),
    normalizedMasked: maskWhatsappNumber(normalizedNumber),
    normalizedLength: normalizedNumber.length,
    countryCode,
    urlValid: Boolean(url)
  });

  return {
    url,
    normalizedNumber,
    sourceFieldId,
    sourceFieldKey
  };
}

function normalizePublicQrUrl(value) {
  const safeValue = String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();

  if (!safeValue) {
    return '';
  }

  try {
    const url = new URL(safeValue);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return '';
    }

    return url.toString();
  } catch {
    return '';
  }
}

function resolvePrintWhatsAppQrCode(labelConfig = {}) {
  if (typeof labelConfig?.printWhatsAppQrCode === 'boolean') {
    return labelConfig.printWhatsAppQrCode;
  }

  if (typeof labelConfig?.generateWhatsAppQrCode === 'boolean') {
    return labelConfig.generateWhatsAppQrCode;
  }

  if (typeof labelConfig?.generateWhatsappQrcode === 'boolean') {
    return labelConfig.generateWhatsappQrcode;
  }

  if (typeof labelConfig?.printQrcode === 'boolean') {
    return labelConfig.printQrcode;
  }

  if (typeof labelConfig?.showQrCode === 'boolean') {
    return labelConfig.showQrCode;
  }

  if (typeof labelConfig?.qrCodeWhatsApp === 'boolean') {
    return labelConfig.qrCodeWhatsApp;
  }

  return false;
}

function toDisplayValue(value) {
  if (value === undefined || value === null) {
    return '';
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => toDisplayValue(entry))
      .filter(Boolean)
      .join(', ');
  }

  if (typeof value === 'boolean') {
    return String(value);
  }

  return String(value).trim();
}

function truncateText(value, maxLength = 42) {
  const safeValue = toDisplayValue(value);

  if (!safeValue || safeValue.length <= maxLength) {
    return safeValue;
  }

  return `${safeValue.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

function sanitizeTsplText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/"/g, '\'')
    .trim();
}

function buildTsplBuffer(lines) {
  return Buffer.concat(lines.flatMap((line) => [
    Buffer.isBuffer(line) ? line : Buffer.from(String(line), 'ascii'),
    Buffer.from('\r\n', 'ascii')
  ]));
}

function buildTsplTestPayload(stage = 1, qrValue = '', textValue = '') {
  const normalizedStage = Number(stage) || 1;
  const lines = [
    'SIZE 100 mm,40 mm',
    'GAP 3 mm,0 mm',
    'SPEED 4',
    'DENSITY 8',
    'DIRECTION 1',
    'REFERENCE 0,0',
    'CLS'
  ];

  if (normalizedStage >= 2) {
    lines.push('BOX 2,2,797,318,2');
  }

  const safeText = sanitizeTsplText(textValue);
  if (safeText) {
    lines.push(`TEXT 40,40,"3",0,2,2,"${safeText}"`);
  }

  const safeQrUrl = normalizePublicQrUrl(qrValue);
  if (normalizedStage >= 4 && safeQrUrl) {
    const qr = buildQrBitmap(safeQrUrl);
    lines.push(Buffer.concat([
      Buffer.from(
        `BITMAP 600,40,${qr.widthBytes},${qr.bitmapHeight},0,`,
        'ascii'
      ),
      qr.bitmap
    ]));
  }

  lines.push('PRINT 1,1');

  return buildTsplBuffer(lines);
}

function buildTsplMinimalTestPayload(textValue = '') {
  return buildTsplTestPayload(1, '', textValue);
}

function getInitials(value) {
  const safeValue = String(value || '').trim();

  if (!safeValue) {
    return '';
  }

  return safeValue
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function humanizeConfiguredKey(value) {
  const key = String(value || '').trim();
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (character) => character.toUpperCase());
}

function normalizeConfiguredField(field, index) {
  const source = field && typeof field === 'object'
    ? field
    : { key: field };
  const fieldId = String(source.fieldId || source.id || '').trim();
  const key = String(source.key || source.fieldKey || source.id || '').trim();
  const role = FIELD_ROLES.has(source.role)
    ? source.role
    : (index === 0 ? 'primary' : 'secondary');

  return {
    fieldId,
    key,
    source: source.source || 'form',
    labelConfigured: source.label !== undefined && source.label !== null,
    roleConfigured: FIELD_ROLES.has(source.role),
    showLabelConfigured: typeof source.showLabel === 'boolean',
    labelPositionConfigured: LABEL_POSITIONS.has(source.labelPosition),
    columnConfigured: [1, 2].includes(Number(source.column)),
    label: source.label === undefined || source.label === null
      ? humanizeConfiguredKey(key)
      : String(source.label).trim(),
    role,
    order: Number.isFinite(Number(source.order)) ? Number(source.order) : index,
    visible: source.visible !== false && role !== 'hidden',
    optional: source.optional === true,
    showLabel: source.showLabel !== false,
    labelPosition: LABEL_POSITIONS.has(source.labelPosition) ? source.labelPosition : 'above',
    column: [1, 2].includes(Number(source.column)) ? Number(source.column) : null,
    originalIndex: index
  };
}

function extractAvailableFormFields(form) {
  const structure = form?.structureJson;
  const items = Array.isArray(structure)
    ? structure
    : (Array.isArray(structure?.items) ? structure.items : []);

  return items
    .filter((item) => item && typeof item === 'object')
    .filter((item) => {
      const structuralTypes = ['section', 'title', 'subtitle', 'separator'];
      return !structuralTypes.includes(normalizeFieldLookupKey(item.kind))
        && !structuralTypes.includes(normalizeFieldLookupKey(item.type));
    })
    .filter((item) => item.visible !== false && item.hidden !== true)
    .map((item, index) => ({
      fieldId: String(item.id || item.publicId || '').trim(),
      key: String(item.name || item.key || item.fieldKey || '').trim(),
      label: String(item.label || item.title || '').trim(),
      dataType: String(item.dataType || item.inputType || item.type || 'text').trim().toLowerCase(),
      order: Number.isFinite(Number(item.position)) ? Number(item.position) : index,
      required: item.required === true
    }))
    .filter((field) => field.fieldId || field.key);
}

function resolveAutomaticLabelFields({
  publishedFormFields,
  registrationData,
  legacyLabelConfig
}) {
  const publishedFields = Array.isArray(publishedFormFields)
    ? publishedFormFields
    : extractAvailableFormFields(registrationData?.form);
  const legacyFields = (Array.isArray(legacyLabelConfig) ? legacyLabelConfig : [])
    .map(normalizeConfiguredField);
  const automaticConfig = publishedFields.map((published, index) => {
    const preference = legacyFields.find((legacy) => (
      legacy.fieldId && published.fieldId && legacy.fieldId === published.fieldId
    )) || legacyFields.find((legacy) => (
      legacy.key && published.key && legacy.key === published.key
    )) || legacyFields.find((legacy) => (
      legacy.key
      && published.key
      && normalizeFieldLookupKey(legacy.key) === normalizeFieldLookupKey(published.key)
    )) || null;

    return {
      fieldId: published.fieldId,
      key: published.key,
      label: published.label,
      role: preference?.roleConfigured
        ? preference.role
        : (index === 0 ? 'primary' : 'secondary'),
      order: published.order ?? index,
      visible: true,
      optional: published.required !== true,
      showLabel: preference?.showLabelConfigured ? preference.showLabel : true,
      labelPosition: preference?.labelPositionConfigured ? preference.labelPosition : 'above',
      column: preference?.columnConfigured ? preference.column : null
    };
  });
  const resolvedFields = resolveConfiguredLabelFields({
    fieldConfig: automaticConfig,
    participantData: registrationData,
    formFields: publishedFields
  });

  Object.defineProperties(resolvedFields, {
    publishedFields: { value: publishedFields, enumerable: false },
    automaticConfig: { value: automaticConfig, enumerable: false }
  });

  return resolvedFields;
}

function normalizeFieldLookupKey(value) {
  return String(value ?? '').normalize('NFKC').trim().toLowerCase();
}

function hasFieldValue(value) {
  return value !== null && value !== undefined && value !== '';
}

function addFieldSource(index, key, value, metadata = {}) {
  const normalizedKey = normalizeFieldLookupKey(key);
  if (!normalizedKey || index.has(normalizedKey)) {
    return;
  }

  index.set(normalizedKey, { key, value, ...metadata });
}

function addObjectFieldSources(index, source, metadata = {}) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return;
  }

  Object.entries(source).forEach(([key, value]) => {
    if (key !== 'fields' && key !== 'normalized') {
      addFieldSource(index, key, value, metadata);
    }
  });
}

function buildParticipantFieldIndex(participantData = {}) {
  const index = new Map();
  const entries = buildRegistrantEntries({
    dataJson: participantData?.dataJson,
    form: participantData?.form
  });

  entries.forEach((entry) => {
    addFieldSource(index, entry?.key, entry?.value, entry);
    addFieldSource(index, entry?.fieldId, entry?.value, entry);
  });

  // A ordem reflete o contrato: resposta estruturada do formulário primeiro,
  // seguida pelas representações normalizadas e pelos formatos legados.
  addObjectFieldSources(index, participantData?.normalizedJson, { source: 'normalizedJson' });
  addObjectFieldSources(index, participantData?.dataJson?.normalized, { source: 'dataJson.normalized' });
  addObjectFieldSources(index, participantData?.data, { source: 'data' });
  addObjectFieldSources(index, participantData?.answers, { source: 'answers' });
  addObjectFieldSources(index, participantData?.customFields, { source: 'customFields' });
  addObjectFieldSources(index, participantData?.registration, { source: 'registration' });
  addObjectFieldSources(index, participantData?.dataJson, { source: 'dataJson' });
  addObjectFieldSources(index, participantData, { source: 'participant' });
  [
    ['registration', participantData?.registrationLabelData],
    ['event', participantData?.eventLabelData],
    ['system', participantData?.systemLabelData]
  ].forEach(([prefix, source]) => {
    if (!source || typeof source !== 'object') return;
    Object.entries(source).forEach(([key, value]) => {
      addFieldSource(index, `${prefix}.${key}`, value, { source: prefix });
      addFieldSource(index, `${prefix}:${key}`, value, { source: prefix });
    });
  });

  return index;
}

function resolveParticipantFieldValue(participantData, key) {
  const normalizedKey = normalizeFieldLookupKey(key);
  if (!normalizedKey) {
    return undefined;
  }

  return buildParticipantFieldIndex(participantData).get(normalizedKey)?.value;
}

function resolveConfiguredLabelFields({ fieldConfig, participantData, formFields }) {
  const participantIndex = buildParticipantFieldIndex(participantData);
  const availableFormFields = Array.isArray(formFields)
    ? formFields
    : extractAvailableFormFields(participantData?.form);
  const validateReferences = Array.isArray(formFields) || Boolean(participantData?.form);
  const orphanFields = [];

  const fields = (Array.isArray(fieldConfig) ? fieldConfig : [])
    .map(normalizeConfiguredField)
    .filter((field) => field.visible)
    .sort((left, right) => left.order - right.order || left.originalIndex - right.originalIndex)
    .map((field, visibleIndex) => {
      const matchedFormField = availableFormFields.find((available) => (
        field.fieldId && String(available.fieldId) === field.fieldId
      )) || availableFormFields.find((available) => (
        field.key && String(available.key) === field.key
      )) || availableFormFields.find((available) => (
        field.key
        && normalizeFieldLookupKey(available.key) === normalizeFieldLookupKey(field.key)
      )) || null;

      if (validateReferences && !matchedFormField) {
        orphanFields.push(field);
        return null;
      }

      const resolvedKey = matchedFormField?.key || field.key;
      const resolvedFieldId = matchedFormField?.fieldId || field.fieldId;
      const entry = (
        resolvedFieldId && participantIndex.get(normalizeFieldLookupKey(resolvedFieldId))
      ) || participantIndex.get(normalizeFieldLookupKey(resolvedKey));
      const value = entry?.value;

      return {
        ...field,
        fieldId: resolvedFieldId,
        key: resolvedKey,
        label: field.labelConfigured
          ? field.label
          : (
            String(matchedFormField?.label || entry?.label || '').trim()
            || humanizeConfiguredKey(resolvedKey)
          ),
        value: truncateText(value, 84),
        role: FIELD_ROLES.has(field.role)
          ? field.role
          : (visibleIndex === 0 ? 'primary' : 'secondary')
      };
    })
    .filter(Boolean)
    .filter((field) => hasFieldValue(field.value) || field.optional !== true);

  Object.defineProperties(fields, {
    orphanFields: { value: orphanFields, enumerable: false },
    availableFormFields: { value: availableFormFields, enumerable: false }
  });

  return fields;
}

function describeDiagnosticValue(value) {
  if (!hasFieldValue(value)) {
    return { present: false };
  }

  const displayValue = toDisplayValue(value);
  return {
    present: true,
    type: Array.isArray(value) ? 'array' : typeof value,
    length: displayValue.length
  };
}

function buildLabelModel({ registrant, event, totemSettings }) {
  const identity = extractRegistrantIdentity({
    dataJson: registrant?.dataJson,
    normalizedJson: registrant?.normalizedJson,
    form: registrant?.form
  });
  const address = event?.addressJson && typeof event.addressJson === 'object' ? event.addressJson : {};
  const contact = event?.contactJson && typeof event.contactJson === 'object' ? event.contactJson : {};
  const labelConfig = totemSettings?.labelConfigJson || {};
  const layoutConfig = totemSettings?.layoutJson || {};
  const configuredLabelFields = (Array.isArray(labelConfig.fields) ? labelConfig.fields : [])
    .filter((field) => !field || typeof field !== 'object' || !field.source || field.source === 'form')
    .filter((field, index, fields) => fields.findIndex((candidate) => (
      (
        field && typeof field === 'object' && field.fieldId
        && candidate && typeof candidate === 'object'
        && candidate.fieldId === field.fieldId
      )
      || (
        (!(field && typeof field === 'object' && field.fieldId))
        && String(field?.key || field).toLowerCase() === String(candidate?.key || candidate).toLowerCase()
      )
    )) === index)
    .slice(0, 5);
  const eventName = event?.name || '';
  const name = identity.participantName || registrant?.name || '';
  const company = identity.company || registrant?.company || '';
  const role = toDisplayValue(registrant?.role);
  const city = identity.city || registrant?.city || address.city || '';
  const phone = identity.phone || registrant?.phone || contact.phone || '';
  const email = identity.email || registrant?.email || '';
  const document = identity.document || registrant?.document || '';
  const ingressType = toDisplayValue(registrant?.ingressType);
  const printWhatsAppQrCode = resolvePrintWhatsAppQrCode(labelConfig);
  const qrConfig = labelConfig.qr && typeof labelConfig.qr === 'object'
    ? labelConfig.qr
    : {};
  const qrEnabled = typeof qrConfig.enabled === 'boolean'
    ? qrConfig.enabled
    : printWhatsAppQrCode;
  const formatSourceValue = (value) => {
    if (value instanceof Date) {
      return value.toISOString().replace('T', ' ').slice(0, 16);
    }
    return value;
  };
  const registrationLabelData = {
    ...(registrant?.normalizedJson && typeof registrant.normalizedJson === 'object'
      ? registrant.normalizedJson
      : {}),
    ...(registrant?.dataJson?.normalized && typeof registrant.dataJson.normalized === 'object'
      ? registrant.dataJson.normalized
      : {})
  };
  const eventLabelData = Object.fromEntries(
    Object.entries(event || {}).map(([key, value]) => [key, formatSourceValue(value)])
  );
  const systemLabelData = {
    registrationPublicId: registrant?.publicId,
    registeredAt: formatSourceValue(registrant?.registeredAt),
    checkedInAt: formatSourceValue(registrant?.checkins?.[0]?.checkedInAt)
  };
  const participantData = {
    ...registrant,
    registrationLabelData,
    eventLabelData,
    systemLabelData
  };
  const whatsappQrResolution = qrEnabled && String(qrConfig.type || 'whatsapp') === 'whatsapp'
    ? resolveWhatsappQr({
        qrConfig,
        participantData,
        formFields: extractAvailableFormFields(registrant?.form)
      })
    : { url: '', normalizedNumber: '', sourceFieldId: '', sourceFieldKey: '' };
  const whatsappQrcode = whatsappQrResolution.url;
  const participantQrcode = '';
  const activeQrcodeValue = normalizePublicQrUrl(whatsappQrcode);
  const activeQrcodeLabel = activeQrcodeValue
    ? toDisplayValue(qrConfig.label)
    : '';
  const availableReferences = [
    ...extractAvailableFormFields(registrant?.form),
    ...configuredLabelFields
      .map(normalizeConfiguredField)
      .filter((field) => field.source !== 'form')
      .map((field) => ({
        fieldId: field.fieldId,
        key: field.key,
        label: field.label
      }))
  ];
  const fieldResolution = resolveConfiguredLabelFields({
    fieldConfig: configuredLabelFields,
    participantData,
    formFields: availableReferences
  });
  const selectedFields = configuredLabelFields;
  const showFieldLabels = labelConfig.showFieldLabels !== false;
  const visibleFields = fieldResolution
    .slice(0, 10)
    .map((field) => (
      showFieldLabels
        ? field
        : { ...field, showLabel: false }
    ));

  if (process.env.LABEL_INPUT_DIAGNOSTICS === 'true') {
    console.log('[LABEL_INPUT_DIAGNOSTIC]', {
      eventId: event?.publicId || null,
      participantId: registrant?.publicId || null,
      configuredFields: selectedFields.map(normalizeConfiguredField).map((field) => ({
        fieldId: field.fieldId,
        key: field.key,
        label: field.label,
        role: field.role,
        order: field.order,
        visible: field.visible,
        showLabel: field.showLabel,
        labelPosition: field.labelPosition,
        column: field.column
      })),
      participantKeys: [...buildParticipantFieldIndex(participantData).keys()],
      availableFormFields: fieldResolution.availableFormFields?.map((field) => ({
        fieldId: field.fieldId,
        key: field.key,
        label: field.label
      })) || [],
      resolvedFields: visibleFields.map((field) => ({
        key: field.key,
        fieldId: field.fieldId,
        label: field.label,
        value: describeDiagnosticValue(field.value),
        role: field.role,
        order: field.order,
        visible: field.visible
      })),
      orphanFields: fieldResolution.orphanFields?.map((field) => ({
        fieldId: field.fieldId,
        key: field.key
      })) || []
    });
    console.log('[LABEL_AUTOMATIC_FIELDS]', {
      publishedFieldsCount: fieldResolution.availableFormFields?.length || 0,
      resolvedFieldsCount: visibleFields.length,
      publishedFields: (fieldResolution.availableFormFields || []).map((field) => ({
        fieldId: field.fieldId,
        key: field.key,
        label: field.label,
        order: field.order
      })),
      resolvedFields: selectedFields.map(normalizeConfiguredField).map((field) => {
        const participantIndex = buildParticipantFieldIndex(participantData);
        const sourceEntry = (
          field.fieldId && participantIndex.get(normalizeFieldLookupKey(field.fieldId))
        ) || participantIndex.get(normalizeFieldLookupKey(field.key));
        return {
          fieldId: field.fieldId,
          key: field.key,
          found: Boolean(sourceEntry),
          hasValue: Boolean(sourceEntry && hasFieldValue(sourceEntry.value))
        };
      })
    });
  }
  const headerConfig = labelConfig.header && typeof labelConfig.header === 'object'
    ? labelConfig.header
    : {};

  

  // 12C2_3_DIRECT_VISIBLE_FIELDS_REPAIR
  // Corrige campos selecionados para a etiqueta quando registros importados
  // nao possuem o fieldId atual do formulario. A correspondencia usa:
  // fieldId -> fieldKey/key -> label -> dados normalizados.
  const normalizeLabelAlias12C23 = (value) => String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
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
return {
    name,
    company,
    role,
    city,
    phone,
    email,
    document,
    event: eventName,
    ingressType,
    logoUrl: layoutConfig.logoUrl || '',
    logoFallback: getInitials(eventName),
    header: {
      showLogo: headerConfig.showLogo !== false,
      showEventName: headerConfig.showEventName !== false,
      subtitle: toDisplayValue(headerConfig.subtitle),
      complementaryText: toDisplayValue(
        headerConfig.complementaryText
        || headerConfig.metadata
      )
    },
    labelLayout: {
      columns: [1, 2].includes(Number(labelConfig?.layout?.columns))
        ? Number(labelConfig.layout.columns)
        : 'auto'
    },
    printLayoutMode: String(labelConfig.printLayoutMode || 'LEGACY').trim().toUpperCase() === 'FREE'
      ? 'FREE'
      : 'LEGACY',
    editorLayout: labelConfig.editorLayout && typeof labelConfig.editorLayout === 'object'
      ? labelConfig.editorLayout
      : null,
    selectedFields,
    visibleFields,
    showFieldLabels,
    orphanFields: fieldResolution.orphanFields || [],
    whatsappQrcode,
    participantQrcode,
    activeQrcodeValue,
    activeQrcodeLabel,
    printWhatsAppQrCode,
    // Por que o QR saiu ou nao: ok | disabled | no-phone
    qrStatus: !qrEnabled ? 'disabled' : (activeQrcodeValue ? 'ok' : 'no-phone'),
    footerText: toDisplayValue(
      totemSettings?.footerText
      || layoutConfig.footerText
      || layoutConfig.labelFooter
    ),
    labelWidth: Number(totemSettings?.printerConfigJson?.labelWidth || 100),
    labelHeight: Number(totemSettings?.printerConfigJson?.labelHeight || 40)
  ,
    visibleFields: repairedVisibleFields12C23
  };
}

const TSPL_FONTS = Object.freeze({
  label: { name: '0', width: 8, height: 14 },
  compact: { name: '0', width: 8, height: 14 },
  regular: { name: '2', width: 12, height: 22 },
  emphasis: { name: '3', width: 16, height: 28 }
});

const TEXT_LINE_GAP = 3;
const FONT_HEIGHT_SAFETY_FACTOR = 1.25;

function getFontLineHeight(font) {
  return Math.ceil(font.height * FONT_HEIGHT_SAFETY_FACTOR);
}

function formatTsplLabel(value) {
  return sanitizeTsplText(value)
    .toLocaleLowerCase('pt-BR')
    .replace(/(^|[\s/(-])([a-z])/g, (match, prefix, letter) => `${prefix}${letter.toLocaleUpperCase('pt-BR')}`);
}

function formatTsplValue(value) {
  return sanitizeTsplText(value).toLocaleUpperCase('pt-BR');
}

function wrapTsplText(value, maxChars, maxLines = 1) {
  const safeValue = sanitizeTsplText(value);
  const safeMaxChars = Math.max(1, Math.floor(maxChars));
  const safeMaxLines = Math.max(1, Math.floor(maxLines));
  const words = safeValue.split(/\s+/).filter(Boolean);
  const lines = [];

  while (words.length && lines.length < safeMaxLines) {
    let line = '';

    while (words.length) {
      const word = words[0];
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= safeMaxChars) {
        line = candidate;
        words.shift();
        continue;
      }

      if (!line) {
        line = word.slice(0, safeMaxChars);
        words[0] = word.slice(safeMaxChars);
      }
      break;
    }

    lines.push(line);
  }

  if (words.length && lines.length) {
    const lastIndex = lines.length - 1;
    const suffix = '...';
    lines[lastIndex] = `${lines[lastIndex].slice(0, Math.max(0, safeMaxChars - suffix.length)).trimEnd()}${suffix}`;
  }

  return lines.length ? lines : [''];
}

function normalizeLayoutFields(fields) {
  const normalized = fields
    .map((field, index) => {
      const source = field && typeof field === 'object' ? field : {};
      const role = FIELD_ROLES.has(source.role)
        ? source.role
        : (index === 0 ? 'primary' : 'secondary');

      return {
        ...source,
        role,
        order: Number.isFinite(Number(source.order)) ? Number(source.order) : index,
        visible: source.visible !== false && role !== 'hidden',
        optional: source.optional === true,
        showLabel: source.showLabel !== false && Boolean(source.label),
        labelPosition: LABEL_POSITIONS.has(source.labelPosition) ? source.labelPosition : 'above'
      };
    })
    .filter((field) => field.visible && (hasFieldValue(field.value) || field.optional !== true))
    .sort((left, right) => left.order - right.order);

  if (normalized.length && !normalized.some((field) => field.role === 'primary')) {
    normalized[0] = { ...normalized[0], role: 'primary' };
  }

  const roleOrder = { primary: 0, secondary: 1, metadata: 2 };
  return normalized.sort((left, right) => (
    (roleOrder[left.role] ?? 1) - (roleOrder[right.role] ?? 1)
    || left.order - right.order
  ));
}

function getFieldLabelHeight(field, labelValueGap = TEXT_LINE_GAP) {
  return field.showLabel && field.labelPosition === 'above'
    ? getFontLineHeight(TSPL_FONTS.label) + labelValueGap
    : 0;
}

function selectFieldGrid(fields, bounds, { preferredColumns = 'auto' } = {}) {
  const labelValueGap = Math.max(10, Math.round(bounds.height * 0.04));
  const fieldBlockGap = Math.max(12, Math.round(bounds.height * 0.05));
  const labelFontScale = 1;
  const valueFontScale = TSPL_FONTS.regular.height / TSPL_FONTS.label.height;
  if (!fields.length) {
    return {
      primary: null,
      secondary: [],
      columns: 1,
      rows: 0,
      primaryHeight: 0,
      rowHeight: 0,
      columnWidth: bounds.width,
      valueFont: TSPL_FONTS.regular,
      primaryFont: TSPL_FONTS.emphasis,
      valueLines: 1,
      labelValueGap,
      fieldBlockGap,
      labelFontScale,
      valueFontScale
    };
  }

  const primary = fields[0];
  const secondary = fields.slice(1);
  const primaryRatio = secondary.length <= 1 ? 0.42 : (secondary.length <= 3 ? 0.34 : 0.28);
  const primaryHeight = secondary.length
    ? Math.floor(bounds.height * primaryRatio)
    : bounds.height;
  const sectionGap = secondary.length ? fieldBlockGap : 0;
  const secondaryHeight = Math.max(0, bounds.height - primaryHeight - sectionGap);
  const columnGap = Math.max(6, Math.round(bounds.width * 0.025));
  const primaryLabelHeight = getFieldLabelHeight(primary, labelValueGap);
  const primaryFont = primaryHeight - primaryLabelHeight >= getFontLineHeight(TSPL_FONTS.emphasis)
    ? TSPL_FONTS.emphasis
    : TSPL_FONTS.regular;
  const candidates = [];

  for (const valueFont of [TSPL_FONTS.regular]) {
    for (const columns of [1, 2, 3]) {
      if (preferredColumns !== 'auto' && columns !== preferredColumns) {
        continue;
      }
      if (
        columns > 1
        && (
          secondary.length < columns
          || bounds.width < (
            (TSPL_FONTS.regular.width * 10 * columns)
            + (columnGap * (columns - 1))
          )
        )
      ) {
        continue;
      }

      const rows = secondary.length ? Math.ceil(secondary.length / columns) : 0;
      const rowGap = rows > 1 ? fieldBlockGap : 0;
      const rowHeight = rows
        ? Math.floor((secondaryHeight - ((rows - 1) * rowGap)) / rows)
        : 0;
      const columnWidth = Math.floor((bounds.width - ((columns - 1) * columnGap)) / columns);
      const maxChars = Math.max(1, Math.floor(columnWidth / valueFont.width));
      const maximumValueLines = rows
        ? Math.max(1, Math.min(2, Math.floor(
            (rowHeight - getFontLineHeight(TSPL_FONTS.label) - labelValueGap)
            / (getFontLineHeight(valueFont) + TEXT_LINE_GAP)
          )))
        : 1;
      const measuredBlockHeight = secondary.reduce((maximum, field) => {
        const inlineLabelWidth = field.showLabel && field.labelPosition === 'inline'
          ? Math.min(
              Math.floor(columnWidth * 0.42),
              (formatTsplLabel(field.label).length * TSPL_FONTS.label.width) + 8
            )
          : 0;
        const fieldMaxChars = Math.max(1, Math.floor(
          Math.max(1, columnWidth - inlineLabelWidth) / valueFont.width
        ));
        const lines = wrapTsplText(formatTsplValue(field.value), fieldMaxChars, maximumValueLines);
        const valueHeight = lines.length * getFontLineHeight(valueFont)
          + Math.max(0, lines.length - 1) * TEXT_LINE_GAP;
        const inlineHeight = field.showLabel && field.labelPosition === 'inline'
          ? getFontLineHeight(TSPL_FONTS.label)
          : 0;
        return Math.max(
          maximum,
          getFieldLabelHeight(field, labelValueGap) + Math.max(valueHeight, inlineHeight)
        );
      }, 0);

      if (rows && rowHeight < measuredBlockHeight) {
        continue;
      }

      const valueLines = maximumValueLines;
      const overflow = secondary.reduce((total, field) => (
        total + Math.max(0, sanitizeTsplText(field.value).length - (maxChars * valueLines))
      ), 0);
      const fontScore = valueFont === TSPL_FONTS.regular ? 1000 : 500;
      const score = fontScore - (overflow * 8) - (columns * 5) - (rows * 20);

      candidates.push({
        columns,
        rows,
        rowHeight,
        rowGap,
        columnGap,
        columnWidth,
        valueFont,
        valueLines,
        score
      });
    }
  }

  const selected = candidates.sort((left, right) => right.score - left.score)[0] || {
    columns: secondary.length > 4 ? 3 : (secondary.length > 2 ? 2 : 1),
    rows: Math.max(1, Math.ceil(
      secondary.length / (secondary.length > 4 ? 3 : (secondary.length > 2 ? 2 : 1))
    )),
    rowHeight: Math.max(
      getFontLineHeight(TSPL_FONTS.compact) + getFontLineHeight(TSPL_FONTS.label),
      Math.floor(secondaryHeight / Math.max(1, secondary.length))
    ),
    rowGap: Math.max(2, Math.round(bounds.height * 0.015)),
    columnGap,
    columnWidth: Math.floor(
      (bounds.width - (((secondary.length > 4 ? 3 : (secondary.length > 2 ? 2 : 1)) - 1) * columnGap))
      / (secondary.length > 4 ? 3 : (secondary.length > 2 ? 2 : 1))
    ),
    valueFont: TSPL_FONTS.regular,
    valueLines: 1,
    labelValueGap,
    fieldBlockGap,
    labelFontScale,
    valueFontScale
  };

  return {
    primary,
    secondary,
    primaryHeight,
    primaryFont,
    sectionGap,
    labelValueGap,
    fieldBlockGap,
    labelFontScale,
    valueFontScale,
    ...selected
  };
}

function buildTsplLayoutTree(labelModel, metrics) {
  const {
    labelWidthDots,
    labelHeightDots,
    marginLeft,
    marginRight,
    marginTop,
    marginBottom
  } = metrics;
  const fields = Array.isArray(labelModel.visibleFields)
    ? normalizeLayoutFields(labelModel.visibleFields).slice(0, 10)
    : [];
  const qrValue = normalizePublicQrUrl(labelModel.activeQrcodeValue || '');
  const hasQr = Boolean(qrValue);
  const horizontalSafeMargin = Math.max(
    marginLeft,
    marginRight,
    Math.round(labelWidthDots * 0.03)
  );
  const availableHeight = labelHeightDots - marginTop - marginBottom;
  const qrAvailableSize = Math.max(0, Math.min(
    labelHeightDots - (horizontalSafeMargin * 2),
    Math.round(labelWidthDots * 0.38)
  ));
  const dotsPerMm = Number(metrics.dotsPerMm || (203 / 25.4));
  const qrRegionMm = Math.min(22, qrAvailableSize / dotsPerMm);
  const qrMatrixAreaMm = Math.max(1, Math.min(20, qrRegionMm - 2));
  const qr = hasQr
    ? buildQrBitmap(qrValue, {
        dotsPerMm,
        regionMm: qrRegionMm,
        matrixAreaMm: qrMatrixAreaMm
      })
    : null;
  const separatorGap = hasQr ? horizontalSafeMargin * 2 : 0;
  const qrWidth = qr ? qr.regionDots : 0;
  const contentRight = labelWidthDots - horizontalSafeMargin - qrWidth - separatorGap;
  const contentWidth = Math.max(120, contentRight - horizontalSafeMargin);
  const headerConfig = labelModel.header && typeof labelModel.header === 'object'
    ? labelModel.header
    : {};
  const hasLogo = headerConfig.showLogo !== false && Boolean(labelModel.logoUrl);
  const logoSize = hasLogo ? Math.floor(availableHeight * 0.18) : 0;
  const logoGap = logoSize ? Math.max(5, Math.round(contentWidth * 0.015)) : 0;
  const headerTextWidth = contentWidth - logoSize - logoGap;
  const eventText = headerConfig.showEventName === false
    ? ''
    : sanitizeTsplText(labelModel.event || '');
  const headerSecondaryTexts = [
    headerConfig.subtitle,
    headerConfig.complementaryText
  ].map(sanitizeTsplText).filter(Boolean);
  const headerFont = eventText.length * TSPL_FONTS.emphasis.width <= headerTextWidth
    ? TSPL_FONTS.emphasis
    : TSPL_FONTS.regular;
  const headerLines = eventText
    ? wrapTsplText(
        eventText,
        Math.max(1, Math.floor(headerTextWidth / headerFont.width)),
        2
      ).map((text) => ({ text, font: headerFont }))
    : [];
  headerSecondaryTexts.forEach((text) => {
    headerLines.push({
      text: wrapTsplText(
        text,
        Math.max(1, Math.floor(headerTextWidth / TSPL_FONTS.compact.width)),
        1
      )[0],
      font: TSPL_FONTS.compact
    });
  });
  const headerTextHeight = headerLines.reduce((total, line, index) => (
    total + line.font.height + (index ? TEXT_LINE_GAP : 0)
  ), 0);
  const hasHeader = Boolean(logoSize || headerLines.length);
  const headerPadding = Math.max(3, Math.round(availableHeight * 0.025));
  const headerHeight = hasHeader ? Math.max(logoSize, headerTextHeight) + headerPadding : 0;
  const footerText = sanitizeTsplText(labelModel.footerText || '');
  const footerHeight = footerText
    ? TSPL_FONTS.compact.height + Math.max(3, Math.round(availableHeight * 0.025))
    : 0;
  const contentTop = marginTop + headerHeight + (hasHeader ? headerPadding : 0);
  const contentBottom = labelHeightDots - marginBottom - footerHeight;
  const contentHeight = Math.max(0, contentBottom - contentTop);
  const preferredColumns = [1, 2].includes(Number(labelModel?.labelLayout?.columns))
    ? Number(labelModel.labelLayout.columns)
    : 'auto';
  const fieldGrid = selectFieldGrid(fields, {
    x: horizontalSafeMargin,
    y: contentTop,
    width: contentWidth,
    height: contentHeight
  }, { preferredColumns });

  return {
    page: {
      x: horizontalSafeMargin,
      y: marginTop,
      width: labelWidthDots - (horizontalSafeMargin * 2),
      height: availableHeight
    },
    header: {
      x: horizontalSafeMargin,
      y: marginTop,
      width: contentWidth,
      height: headerHeight,
      logoSize,
      textX: horizontalSafeMargin + logoSize + logoGap,
      font: headerFont,
      lines: headerLines
    },
    content: {
      x: horizontalSafeMargin,
      y: contentTop,
      width: contentWidth,
      height: contentHeight,
      grid: fieldGrid
    },
    qr: qr ? {
      value: qrValue,
      bitmap: qr.bitmap,
      widthBytes: qr.widthBytes,
      bitmapWidth: qr.bitmapWidth,
      bitmapHeight: qr.bitmapHeight,
      packedWidthDots: qr.packedWidthDots,
      moduleCount: qr.moduleCount,
      estimatedVersion: qr.estimatedVersion,
      errorCorrection: qr.errorCorrection,
      maskPattern: qr.maskPattern,
      moduleDots: qr.moduleDots,
      printedSize: qr.bitmapWidth,
      quietZone: qr.quietZoneDots,
      x: labelWidthDots - horizontalSafeMargin - qrWidth,
      y: Math.max(horizontalSafeMargin, Math.floor((labelHeightDots - qr.regionDots) / 2)),
      width: qrWidth,
      height: qr.regionDots,
      bitmapOffset: qr.offsetDots,
      physicalWidthMm: qr.physicalWidthMm,
      physicalHeightMm: qr.physicalHeightMm,
      packedPhysicalWidthMm: qr.packedPhysicalWidthMm,
      contentLength: qr.contentLength,
      diagnostic: qr.diagnostic,
      separatorX: contentRight + Math.floor(separatorGap / 2),
      marker: ''
    } : null,
    footer: footerText ? {
      text: footerText,
      x: horizontalSafeMargin,
      y: labelHeightDots - marginBottom - TSPL_FONTS.compact.height,
      width: contentWidth,
      font: TSPL_FONTS.compact
    } : null
  };
}

function calculateSecondaryFieldPlacements(content) {
  const { grid } = content;
  if (!grid.secondary.length) {
    return [];
  }

  const secondaryTop = content.y + grid.primaryHeight + grid.sectionGap;
  const contentBottom = content.y + content.height;
  const availableHeight = Math.max(0, contentBottom - secondaryTop);
  const columns = Array.from({ length: grid.columns }, () => []);

  grid.secondary.forEach((field, index) => {
    const column = Math.min(grid.columns - 1, Math.floor(index / grid.rows));
    columns[column].push({ field, index, column });
  });

  return columns.flatMap((columnFields, column) => {
    const measured = columnFields.map(({ field, index }) => {
      const valueFont = grid.valueFont;
      const inlineLabelWidth = field.showLabel && field.labelPosition === 'inline'
        ? Math.min(
            Math.floor(grid.columnWidth * 0.42),
            (formatTsplLabel(field.label).length * TSPL_FONTS.label.width) + 8
          )
        : 0;
      const valueWidth = Math.max(1, grid.columnWidth - inlineLabelWidth);
      const maxChars = Math.max(1, Math.floor(valueWidth / valueFont.width));
      const valueLines = wrapTsplText(formatTsplValue(field.value), maxChars, grid.valueLines);
      const valueHeight = valueLines.length * getFontLineHeight(valueFont)
        + Math.max(0, valueLines.length - 1) * TEXT_LINE_GAP;
      const labelHeight = getFieldLabelHeight(field, grid.labelValueGap);
      const inlineHeight = field.showLabel && field.labelPosition === 'inline'
        ? getFontLineHeight(TSPL_FONTS.label)
        : 0;

      return {
        field,
        index,
        column,
        valueFont,
        inlineLabelWidth,
        valueLines,
        labelHeight,
        blockHeight: labelHeight + Math.max(valueHeight, inlineHeight)
      };
    });
    const blocksHeight = measured.reduce((total, item) => total + item.blockHeight, 0);
    const remainingHeight = Math.max(0, availableHeight - blocksHeight);
    const cursorGap = measured.length > 1
      ? Math.min(grid.fieldBlockGap, Math.floor(remainingHeight / (measured.length - 1)))
      : 0;
    let cursorY = secondaryTop;

    return measured.map((item) => {
      const placement = {
        ...item,
        x: content.x + (column * (grid.columnWidth + grid.columnGap)),
        y: cursorY
      };
      cursorY += item.blockHeight + cursorGap;
      return placement;
    });
  }).sort((left, right) => left.index - right.index);
}

function validateTsplLayoutTree(tree) {
  const pageRight = tree.page.x + tree.page.width;
  const pageBottom = tree.page.y + tree.page.height;
  const contentRight = tree.content.x + tree.content.width;
  const contentBottom = tree.content.y + tree.content.height;

  if (
    tree.header.x < tree.page.x
    || tree.header.y < tree.page.y
    || tree.header.x + tree.header.width > pageRight
    || tree.header.y + tree.header.height > tree.content.y
  ) {
    throw new Error('TSPL layout header exceeds its allocated region.');
  }

  if (
    tree.content.x < tree.page.x
    || contentRight > pageRight
    || contentBottom > pageBottom
  ) {
    throw new Error('TSPL layout content exceeds the printable region.');
  }

  if (tree.footer && contentBottom > tree.footer.y) {
    throw new Error('TSPL layout content overlaps the footer.');
  }

  if (tree.qr) {
    const qrRight = tree.qr.x + tree.qr.width;
    const qrBottom = tree.qr.y + tree.qr.height;
    if (
      contentRight >= tree.qr.separatorX
      || tree.qr.x < tree.qr.separatorX
      || qrRight > pageRight
      || tree.qr.y < tree.page.y
      || qrBottom > pageBottom
    ) {
      throw new Error('TSPL layout QR region overlaps another region.');
    }
  }

  if (tree.content.grid.primary) {
    const { primary, primaryFont, primaryHeight } = tree.content.grid;
    const labelHeight = getFieldLabelHeight(primary, tree.content.grid.labelValueGap);
    const availableValueHeight = Math.max(0, primaryHeight - labelHeight);
    const maxChars = Math.max(1, Math.floor(tree.content.width / primaryFont.width));
    const maxLines = Math.max(1, Math.min(2, Math.floor(
      (availableValueHeight + TEXT_LINE_GAP)
      / (getFontLineHeight(primaryFont) + TEXT_LINE_GAP)
    )));
    const lines = wrapTsplText(formatTsplValue(primary.value), maxChars, maxLines);
    const valueHeight = lines.length * getFontLineHeight(primaryFont)
      + Math.max(0, lines.length - 1) * TEXT_LINE_GAP;
    if (labelHeight + valueHeight > primaryHeight) {
      throw new Error('TSPL layout primary field exceeds its allocated region.');
    }
  }

  calculateSecondaryFieldPlacements(tree.content).forEach((placement) => {
    if (placement.y + placement.blockHeight > contentBottom) {
      throw new Error('TSPL layout field exceeds its allocated row.');
    }
  });

  return true;
}

function renderTsplLayoutTree(tree, { rotation = 0 } = {}) {
  const commands = [];
  const { header, content, qr, footer } = tree;

  if (header.logoSize) {
    commands.push(
      `BOX ${header.x},${header.y},${header.x + header.logoSize},${header.y + header.logoSize},2`,
      `TEXT ${header.x + 8},${header.y + 8},"0",${rotation},1,1,"${sanitizeTsplText(tree.logoFallback || '')}"`
    );
  }

  let headerLineY = header.y;
  header.lines.forEach((line, index) => {
    if (index) {
      headerLineY += TEXT_LINE_GAP;
    }
    commands.push(
      `TEXT ${header.textX},${headerLineY},"${line.font.name}",${rotation},1,1,"${line.text}"`
    );
    headerLineY += line.font.height;
  });
  if (header.height) {
    commands.push(`BAR ${header.x},${header.y + header.height - 2},${header.width},2`);
  }

  const { grid } = content;
  if (grid.primary) {
    const primaryLabelY = content.y;
    const primaryInlineLabelWidth = grid.primary.showLabel && grid.primary.labelPosition === 'inline'
      ? (sanitizeTsplText(grid.primary.label).length * TSPL_FONTS.label.width) + 10
      : 0;
    const primaryValueX = content.x + primaryInlineLabelWidth;
    const primaryValueWidth = content.width - primaryInlineLabelWidth;
    const primaryValueY = primaryLabelY + getFieldLabelHeight(grid.primary, grid.labelValueGap);
    const primaryFont = grid.primaryFont || TSPL_FONTS.emphasis;
    const primaryLineHeight = getFontLineHeight(primaryFont);
    const primaryMaxChars = Math.max(1, Math.floor(primaryValueWidth / primaryFont.width));
    const primaryMaxLines = Math.max(1, Math.min(2, Math.floor(
      (grid.primaryHeight - getFieldLabelHeight(grid.primary, grid.labelValueGap))
      / (primaryLineHeight + TEXT_LINE_GAP)
    )));
    const primaryLines = wrapTsplText(formatTsplValue(grid.primary.value), primaryMaxChars, primaryMaxLines);
    const primaryLabel = wrapTsplText(
      formatTsplLabel(grid.primary.label),
      Math.max(1, Math.floor(content.width / TSPL_FONTS.label.width)),
      1
    )[0];
    if (grid.primary.showLabel) {
      commands.push(
        `TEXT ${content.x},${primaryLabelY},"${TSPL_FONTS.label.name}",${rotation},1,1,"${primaryLabel}"`
      );
    }
    commands.push(...primaryLines.map((line, lineIndex) => (
      `TEXT ${primaryValueX},${primaryValueY + (lineIndex * (primaryLineHeight + TEXT_LINE_GAP))},"${primaryFont.name}",${rotation},1,1,"${line}"`
    )));
  }

  calculateSecondaryFieldPlacements(content).forEach((placement) => {
    const {
      field,
      x,
      y,
      valueFont,
      inlineLabelWidth,
      valueLines,
      labelHeight
    } = placement;
    const valueX = x + inlineLabelWidth;
    const valueY = y + labelHeight;
    const labelLine = wrapTsplText(
      formatTsplLabel(field.label),
      Math.max(1, Math.floor(grid.columnWidth / TSPL_FONTS.label.width)),
      1
    )[0];
    if (field.showLabel) {
      commands.push(
        `TEXT ${x},${y},"${TSPL_FONTS.label.name}",${rotation},1,1,"${labelLine}"`
      );
    }
    valueLines.forEach((line, lineIndex) => {
      commands.push(
        `TEXT ${valueX},${valueY + (lineIndex * (getFontLineHeight(valueFont) + TEXT_LINE_GAP))},"${valueFont.name}",${rotation},1,1,"${line}"`
      );
    });
  });

  if (qr) {
    commands.push(
      `BAR ${qr.separatorX},${qr.y},3,${qr.height}`
    );
    commands.push(
      Buffer.concat([
        Buffer.from(
          `BITMAP ${qr.x + qr.bitmapOffset},${qr.y + qr.bitmapOffset},${qr.widthBytes},${qr.bitmapHeight},${BITMAP_MODE},`,
          'ascii'
        ),
        qr.bitmap
      ])
    );
  }

  if (footer) {
    const footerLines = wrapTsplText(
      footer.text,
      Math.max(1, Math.floor(footer.width / footer.font.width)),
      1
    );
    commands.push(
      `TEXT ${footer.x},${footer.y},"${footer.font.name}",${rotation},1,1,"${footerLines[0]}"`
    );
  }

  return commands;
}

function buildTsplLegacyLabelPayload(labelModel, printerConfig = {}) {
  const width = Number(printerConfig.labelWidth || labelModel.labelWidth || 100);
  const height = Number(printerConfig.labelHeight || labelModel.labelHeight || 40);
  const dpi = Number(printerConfig.dpi || 203);
  const dotsPerMm = dpi / 25.4;
  const metrics = {
    labelWidthDots: Math.round(width * dotsPerMm),
    labelHeightDots: Math.round(height * dotsPerMm),
    dotsPerMm,
    marginLeft: Math.max(16, Math.round(dotsPerMm * Number(printerConfig.marginLeft ?? 2))),
    marginRight: Math.max(16, Math.round(dotsPerMm * Number(printerConfig.marginRight ?? 2))),
    marginTop: Math.max(14, Math.round(dotsPerMm * Number(printerConfig.marginTop ?? 2))),
    marginBottom: Math.max(14, Math.round(dotsPerMm * Number(printerConfig.marginBottom ?? 2)))
  };
  const speed = ({ low: 2, normal: 4, high: 6 })[printerConfig.speed] || 4;
  const density = Math.min(15, Math.max(1, Number(printerConfig.density || 8)));
  const offsetX = Math.round(dotsPerMm * Number(printerConfig.offsetHorizontal || 0));
  const offsetY = Math.round(dotsPerMm * Number(printerConfig.offsetVertical || 0));
  const rotation = ({ portrait: 90, landscape: 0, 180: 180, 270: 270 })[String(printerConfig.orientation || 'landscape')] ?? 0;
  const tree = buildTsplLayoutTree(labelModel, metrics);
  tree.logoFallback = labelModel.logoFallback || '';
  validateTsplLayoutTree(tree);

  if (process.env.LABEL_INPUT_DIAGNOSTICS === 'true') {
    console.log('[LABEL_COMPOSITION_INPUT]', {
      header: {
        enabled: tree.header.height > 0,
        lineCount: tree.header.lines.length,
        hasLogo: tree.header.logoSize > 0
      },
      fieldsCount: tree.content.grid.primary
        ? 1 + tree.content.grid.secondary.length
        : 0,
      fields: [
        tree.content.grid.primary,
        ...tree.content.grid.secondary
      ].filter(Boolean).map((field) => ({
        key: field.key,
        label: field.label,
        value: describeDiagnosticValue(field.value),
        role: field.role,
        order: field.order,
        column: field.column
      })),
      qr: {
        enabled: Boolean(tree.qr),
        protocol: tree.qr ? new URL(tree.qr.value).protocol : null
      }
    });
  }
  if (tree.qr && process.env.LABEL_QR_DIAGNOSTICS === 'true') {
    const diagnosticQr = tree.qr;
    const qrCommandX = diagnosticQr.x + diagnosticQr.bitmapOffset;
    const qrCommandY = diagnosticQr.y + diagnosticQr.bitmapOffset;
    console.info('[TSPL_QR_DIAGNOSTICS]', {
      estimatedVersion: diagnosticQr.estimatedVersion,
      moduleCount: diagnosticQr.moduleCount,
      qrUrlLength: diagnosticQr.contentLength,
      moduleSize: diagnosticQr.moduleDots,
      qrX: qrCommandX,
      qrY: qrCommandY,
      totalWidthDots: diagnosticQr.bitmapWidth,
      totalHeightDots: diagnosticQr.bitmapHeight,
      totalSizeMm: diagnosticQr.physicalWidthMm,
      quietZoneDots: diagnosticQr.quietZone,
      quietZoneMm: Number((diagnosticQr.quietZone / dotsPerMm).toFixed(2)),
      distanceFromSeparator: qrCommandX - diagnosticQr.separatorX,
      distanceFromTopEdge: qrCommandY,
      distanceFromBottomEdge: metrics.labelHeightDots
        - (qrCommandY + diagnosticQr.bitmapHeight),
      distanceFromRightEdge: metrics.labelWidthDots
        - (qrCommandX + diagnosticQr.packedWidthDots),
      errorCorrection: diagnosticQr.errorCorrection,
      maskPattern: diagnosticQr.maskPattern
    });
  }
  const lines = [
    `SIZE ${width} mm, ${height} mm`,
    `GAP ${Number(printerConfig.gapMm || 3)} mm, 0 mm`,
    `SPEED ${speed}`,
    `DENSITY ${density}`,
    `REFERENCE ${offsetX},${offsetY}`,
    'DIRECTION 1',
    'CLS',
    ...renderTsplLayoutTree(tree, { rotation }),
    'PRINT 1,1'
  ];

  const buffer = buildTsplBuffer(lines);
  if (tree.qr) {
    const qrCommandX = tree.qr.x + tree.qr.bitmapOffset;
    const qrCommandY = tree.qr.y + tree.qr.bitmapOffset;
    buffer.qrDiagnostics = {
      contentLength: tree.qr.contentLength,
      errorCorrection: tree.qr.errorCorrection,
      estimatedQrVersion: tree.qr.estimatedVersion,
      moduleCount: tree.qr.moduleCount,
      maskPattern: tree.qr.maskPattern,
      moduleDots: tree.qr.moduleDots,
      renderedQrDots: tree.qr.bitmapWidth,
      quietZoneDots: tree.qr.quietZone,
      quietZoneModules: 4,
      bitmapWidth: tree.qr.packedWidthDots,
      bitmapHeight: tree.qr.bitmapHeight,
      physicalWidthMm: tree.qr.packedPhysicalWidthMm,
      physicalHeightMm: tree.qr.physicalHeightMm,
      qrX: qrCommandX,
      qrY: qrCommandY,
      distanceFromSeparator: qrCommandX - tree.qr.separatorX,
      distanceFromRightEdge: metrics.labelWidthDots - (qrCommandX + tree.qr.packedWidthDots),
      commandSummary: `BITMAP x=${qrCommandX},y=${qrCommandY},WIDTH_BYTES=${tree.qr.widthBytes},HEIGHT=${tree.qr.bitmapHeight},MODE=0`
    };
    console.info('[QR_BITMAP_GENERATED]', buffer.qrDiagnostics);
    console.info('[QR_BITMAP_DIAGNOSTIC]', tree.qr.diagnostic);
  }
  return buffer;
}


const FREE_PRINT_LAYOUT_MODE = 'FREE';
const FREE_PRINT_SAFE_MARGIN_MM = 2;
const FREE_PRINT_QR_GAP_MM = 2;
const FREE_PRINT_BLOCK_GAP_MM = 0.8;
const FREE_PRINT_MIN_TEXT_WIDTH_MM = 18;
const FREE_PRINT_TEXT_PADDING_MM = 0.8;
const FREE_PRINT_ALIGNMENTS = new Set(['start', 'center', 'end']);

function normalizeFreePrintMode(value) {
  return String(value || 'LEGACY').trim().toUpperCase() === FREE_PRINT_LAYOUT_MODE
    ? FREE_PRINT_LAYOUT_MODE
    : 'LEGACY';
}

function normalizeFreePrintElement(element) {
  const source = element && typeof element === 'object' ? element : {};
  const type = ['logo', 'title', 'field', 'qr'].includes(source.type)
    ? source.type
    : '';
  if (!type) return null;

  const normalized = {
    id: String(source.id || '').trim(),
    type,
    label: String(source.label || '').trim(),
    fieldKey: String(source.fieldKey || '').trim(),
    x: Number(source.x),
    y: Number(source.y),
    width: Number(source.width),
    height: Number(source.height),
    fontSizeMm: Number(source.fontSizeMm),
    alignY: FREE_PRINT_ALIGNMENTS.has(source.alignY)
      ? source.alignY
      : (type === 'title' ? 'center' : 'start'),
    alignX: FREE_PRINT_ALIGNMENTS.has(source.alignX)
      ? source.alignX
      : 'start'
  };

  if (
    !normalized.id
    || !Number.isFinite(normalized.x)
    || !Number.isFinite(normalized.y)
    || !Number.isFinite(normalized.width)
    || !Number.isFinite(normalized.height)
    || normalized.width <= 0
    || normalized.height <= 0
  ) {
    return null;
  }

  if (!Number.isFinite(normalized.fontSizeMm)) {
    normalized.fontSizeMm = type === 'title' ? 2.8 : 2.2;
  }

  return normalized;
}

function getFreePrintElements(labelModel) {
  const editorLayout = labelModel?.editorLayout;
  if (!editorLayout || editorLayout.enabled !== true || !Array.isArray(editorLayout.elements)) {
    return [];
  }

  const headerConfig = labelModel?.header && typeof labelModel.header === 'object'
    ? labelModel.header
    : {};

  return editorLayout.elements
    .map(normalizeFreePrintElement)
    .filter(Boolean)
    .filter((element) => {
      if (element.type === 'logo' && headerConfig.showLogo === false) return false;
      if (element.type === 'title' && headerConfig.showEventName === false) return false;
      return true;
    })
    .slice(0, 32);
}

function freeRangesOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

function freeRectanglesOverlap(a, b, gap = 0) {
  return freeRangesOverlap(a.x, a.x + a.width, b.x - gap, b.x + b.width + gap)
    && freeRangesOverlap(a.y, a.y + a.height, b.y - gap, b.y + b.height + gap);
}

function estimateFreeWrappedLineCount(text, widthMm, fontSizeMm) {
  const normalizedText = String(text || '').trim();
  if (!normalizedText) return 1;

  const usableWidth = Math.max(4, Number(widthMm) - (FREE_PRINT_TEXT_PADDING_MM * 2));
  const averageCharacterWidth = Math.max(0.72, Number(fontSizeMm || 2.2) * 0.64);
  const maxUnitsPerLine = Math.max(4, Math.floor(usableWidth / averageCharacterWidth));
  const words = normalizedText.split(/\s+/).filter(Boolean);
  let lines = 1;
  let currentUnits = 0;

  words.forEach((word) => {
    const wordUnits = Math.max(1, word.length);
    const separator = currentUnits > 0 ? 1 : 0;

    if (currentUnits > 0 && currentUnits + separator + wordUnits > maxUnitsPerLine) {
      lines += 1;
      currentUnits = wordUnits;
      return;
    }

    if (wordUnits > maxUnitsPerLine) {
      const extraLines = Math.max(0, Math.ceil(wordUnits / maxUnitsPerLine) - 1);
      lines += extraLines;
      currentUnits = wordUnits % maxUnitsPerLine;
      return;
    }

    currentUnits += separator + wordUnits;
  });

  return Math.max(1, lines);
}

function wrapFreeBitmapText(value, widthMm, fontSizeMm, maxLines = 3) {
  const safeValue = sanitizeTsplText(value);
  if (!safeValue) return '';

  const usableWidth = Math.max(4, Number(widthMm) - (FREE_PRINT_TEXT_PADDING_MM * 2));
  const averageCharacterWidth = Math.max(0.72, Number(fontSizeMm || 2.2) * 0.64);
  const maxChars = Math.max(4, Math.floor(usableWidth / averageCharacterWidth));

  return wrapTsplText(safeValue, maxChars, maxLines).join('\n');
}

function resolveFreePrintField(labelModel, element) {
  if (element.type !== 'field') return null;
  const lookup = normalizeFieldLookupKey(element.fieldKey);
  if (!lookup) return null;

  return (Array.isArray(labelModel?.visibleFields) ? labelModel.visibleFields : []).find((field) => (
    normalizeFieldLookupKey(field?.fieldId) === lookup
    || normalizeFieldLookupKey(field?.key) === lookup
  )) || null;
}

function resolveFreePrintText(labelModel, element) {
  if (element.type === 'title') {
    return {
      label: '',
      value: sanitizeTsplText(labelModel?.event || ''),
      showLabel: false
    };
  }

  const field = resolveFreePrintField(labelModel, element);
  const allowFieldLabel = (
    labelModel?.showFieldLabels !== false
    && field?.showLabel !== false
  );

  return {
    label: allowFieldLabel
      ? sanitizeTsplText(field?.label || element.label || '')
      : '',
    value: sanitizeTsplText(field?.value || ''),
    showLabel: allowFieldLabel && Boolean(field?.label || element.label)
  };
}

function estimateFreeTextHeightMm(labelModel, element, widthMm) {
  const fontSizeMm = Math.max(1, Number(element.fontSizeMm || (element.type === 'title' ? 2.8 : 2.2)));
  const lineHeightMm = fontSizeMm * 1.16;
  const text = resolveFreePrintText(labelModel, element);

  if (element.type === 'title') {
    const lines = estimateFreeWrappedLineCount(text.value, widthMm, fontSizeMm);
    return Math.max(
      Number(element.height),
      (lines * lineHeightMm) + (FREE_PRINT_TEXT_PADDING_MM * 2)
    );
  }

  const valueLines = estimateFreeWrappedLineCount(text.value, widthMm, fontSizeMm);
  const labelSizeMm = Math.max(1.2, fontSizeMm * 0.58);
  const labelHeightMm = text.showLabel ? labelSizeMm * 1.05 : 0;
  const spacingMm = text.showLabel ? 0.35 : 0;

  return Math.max(
    Number(element.height),
    labelHeightMm
      + spacingMm
      + (valueLines * lineHeightMm)
      + (FREE_PRINT_TEXT_PADDING_MM * 2)
  );
}

function buildFreePrintFlow(labelModel, sourceElements, widthMm, heightMm) {
  const safe = FREE_PRINT_SAFE_MARGIN_MM;
  const safeBottom = heightMm - safe;
  const qr = sourceElements.find((element) => element.type === 'qr') || null;
  const resolvedTextElements = [];

  // Processa os textos de cima para baixo (pela posição Y), não pela ordem da lista.
  // Assim, arrastar um campo para cima de outro funciona e não "volta" sozinho.
  const flowOrder = sourceElements.map((_, index) => index).sort((left, right) => (
    (Number(sourceElements[left].y) - Number(sourceElements[right].y)) || (Number(sourceElements[left].x) - Number(sourceElements[right].x)) || (left - right)
  ));
  const flowed = new Array(sourceElements.length);
  const flowElement = (baseElement) => {
    const bounded = {
      ...baseElement,
      x: Math.max(safe, Math.min(widthMm - safe - baseElement.width, baseElement.x)),
      y: Math.max(safe, Math.min(heightMm - safe - baseElement.height, baseElement.y)),
      width: Math.min(baseElement.width, widthMm - (safe * 2)),
      height: Math.min(baseElement.height, heightMm - (safe * 2))
    };

    if (!['title', 'field'].includes(bounded.type)) {
      return { ...bounded, autoAdjusted: false };
    }

    let nextWidth = bounded.width;
    let nextY = bounded.y;
    let nextHeight = estimateFreeTextHeightMm(labelModel, bounded, nextWidth);

    if (qr) {
      const qrTop = qr.y - FREE_PRINT_QR_GAP_MM;
      const qrBottom = qr.y + qr.height + FREE_PRINT_QR_GAP_MM;
      const verticalQrOverlap = freeRangesOverlap(nextY, nextY + nextHeight, qrTop, qrBottom);
      const horizontalQrOverlap = freeRangesOverlap(
        bounded.x,
        bounded.x + nextWidth,
        qr.x - FREE_PRINT_QR_GAP_MM,
        qr.x + qr.width + FREE_PRINT_QR_GAP_MM
      );

      if (verticalQrOverlap && horizontalQrOverlap) {
        const widthBeforeQr = qr.x - FREE_PRINT_QR_GAP_MM - bounded.x;
        if (widthBeforeQr >= FREE_PRINT_MIN_TEXT_WIDTH_MM) {
          nextWidth = Math.min(nextWidth, widthBeforeQr);
          nextHeight = estimateFreeTextHeightMm(labelModel, bounded, nextWidth);
        } else {
          nextY = Math.max(nextY, qrBottom);
        }
      }
    }

    resolvedTextElements.forEach((previous) => {
      const nextRect = { x: bounded.x, y: nextY, width: nextWidth, height: nextHeight };
      if (freeRectanglesOverlap(nextRect, previous, FREE_PRINT_BLOCK_GAP_MM)) {
        nextY = previous.y + previous.height + FREE_PRINT_BLOCK_GAP_MM;
      }
    });

    if (qr) {
      const nextRect = { x: bounded.x, y: nextY, width: nextWidth, height: nextHeight };
      if (freeRectanglesOverlap(nextRect, qr, FREE_PRINT_QR_GAP_MM)) {
        const widthBeforeQr = qr.x - FREE_PRINT_QR_GAP_MM - bounded.x;
        if (widthBeforeQr >= FREE_PRINT_MIN_TEXT_WIDTH_MM) {
          nextWidth = Math.min(nextWidth, widthBeforeQr);
          nextHeight = estimateFreeTextHeightMm(labelModel, bounded, nextWidth);
        } else {
          nextY = qr.y + qr.height + FREE_PRINT_QR_GAP_MM;
        }
      }
    }

    if (nextY + nextHeight > safeBottom) {
      const error = new Error(`O campo ${bounded.label || bounded.id} nao cabe na area segura do layout personalizado.`);
      error.code = 'FREE_LABEL_LAYOUT_OVERFLOW';
      throw error;
    }

    const next = {
      ...bounded,
      y: Number(nextY.toFixed(2)),
      width: Number(nextWidth.toFixed(2)),
      height: Number(nextHeight.toFixed(2)),
      autoAdjusted: (
        Math.abs(nextY - bounded.y) > 0.05
        || Math.abs(nextWidth - bounded.width) > 0.05
        || Math.abs(nextHeight - bounded.height) > 0.05
      )
    };

    resolvedTextElements.push({ x: next.x, y: next.y, width: next.width, height: next.height });
    return next;
  };
  flowOrder.forEach((index) => { flowed[index] = flowElement(sourceElements[index]); });
  return flowed;
}

function resolveFreeTsplFont(fontSizeMm) {
  const size = Math.max(1, Number(fontSizeMm || 2.2));

  if (size <= 2.1) {
    return { name: '0', width: 8, height: 14, xScale: 1, yScale: 1 };
  }
  if (size <= 3.0) {
    return { name: '2', width: 12, height: 22, xScale: 1, yScale: 1 };
  }
  if (size <= 3.7) {
    return { name: '3', width: 16, height: 28, xScale: 1, yScale: 1 };
  }
  if (size <= 4.3) {
    return { name: '0', width: 16, height: 28, xScale: 2, yScale: 2 };
  }

  return { name: '0', width: 16, height: 42, xScale: 2, yScale: 3 };
}

function resolveFreeTextX({ x, width, line, font, alignX }) {
  const safeAlign = FREE_PRINT_ALIGNMENTS.has(alignX) ? alignX : 'start';
  const charWidth = Math.max(1, Number(font?.width || 8) * Number(font?.xScale || 1));
  const renderedWidth = Math.min(width, String(line || '').length * charWidth);

  if (safeAlign === 'center') {
    return x + Math.max(0, Math.floor((width - renderedWidth) / 2));
  }

  if (safeAlign === 'end') {
    return x + Math.max(0, width - renderedWidth);
  }

  return x;
}

function renderFreeTsplTextBlock({ labelModel, element, dotsPerMm, rotation }) {
  const commands = [];
  const text = resolveFreePrintText(labelModel, element);
  const valueFont = resolveFreeTsplFont(element.fontSizeMm);
  const labelFont = { name: '0', width: 8, height: 14, xScale: 1, yScale: 1 };
  const x = Math.round(element.x * dotsPerMm);
  const y = Math.round(element.y * dotsPerMm);
  const width = Math.max(1, Math.round(element.width * dotsPerMm));
  const height = Math.max(1, Math.round(element.height * dotsPerMm));
  const labelGap = text.showLabel ? Math.max(2, Math.round(dotsPerMm * 0.35)) : 0;
  const labelHeight = text.showLabel ? labelFont.height : 0;
  const valueWidth = width;
  const maxChars = Math.max(1, Math.floor(valueWidth / valueFont.width));
  const maxValueLines = Math.max(1, Math.min(4, Math.floor(
    Math.max(valueFont.height, height - labelHeight - labelGap)
    / Math.max(1, valueFont.height + TEXT_LINE_GAP)
  )));
  const valueLines = wrapTsplText(
    element.type === 'title' ? text.value : formatTsplValue(text.value),
    maxChars,
    maxValueLines
  );
  const valueHeight = valueLines.length * valueFont.height
    + Math.max(0, valueLines.length - 1) * TEXT_LINE_GAP;
  const totalHeight = labelHeight + labelGap + valueHeight;
  const alignY = FREE_PRINT_ALIGNMENTS.has(element.alignY) ? element.alignY : (element.type === 'title' ? 'center' : 'start');
  const alignX = FREE_PRINT_ALIGNMENTS.has(element.alignX) ? element.alignX : 'start';
  let cursorY = y;

  if (alignY === 'center') {
    cursorY = y + Math.max(0, Math.floor((height - totalHeight) / 2));
  } else if (alignY === 'end') {
    cursorY = y + Math.max(0, height - totalHeight);
  }

  if (text.showLabel) {
    const labelLine = wrapTsplText(
      formatTsplLabel(text.label),
      Math.max(1, Math.floor(width / labelFont.width)),
      1
    )[0];
    const labelX = resolveFreeTextX({
      x,
      width,
      line: labelLine,
      font: labelFont,
      alignX
    });
    commands.push(
      `TEXT ${labelX},${cursorY},"${labelFont.name}",${rotation},${labelFont.xScale},${labelFont.yScale},"${labelLine}"`
    );
    cursorY += labelHeight + labelGap;
  }

  valueLines.forEach((line, index) => {
    const valueX = resolveFreeTextX({
      x,
      width,
      line,
      font: valueFont,
      alignX
    });
    commands.push(
      `TEXT ${valueX},${cursorY + (index * (valueFont.height + TEXT_LINE_GAP))},"${valueFont.name}",${rotation},${valueFont.xScale},${valueFont.yScale},"${line}"`
    );
  });

  return commands;
}

function validateFreePrintElements(elements, widthMm, heightMm) {
  const safe = FREE_PRINT_SAFE_MARGIN_MM;
  const qr = elements.find((element) => element.type === 'qr') || null;

  elements.forEach((element) => {
    if (
      element.x < safe
      || element.y < safe
      || element.x + element.width > widthMm - safe + 0.01
      || element.y + element.height > heightMm - safe + 0.01
    ) {
      const error = new Error(`O elemento ${element.label || element.id} esta fora da area segura.`);
      error.code = 'FREE_LABEL_ELEMENT_OUTSIDE_SAFE_AREA';
      throw error;
    }

    if (qr && ['title', 'field'].includes(element.type) && freeRectanglesOverlap(element, qr, FREE_PRINT_QR_GAP_MM - 0.01)) {
      const error = new Error(`O elemento ${element.label || element.id} ainda colide com o QR Code.`);
      error.code = 'FREE_LABEL_QR_COLLISION';
      throw error;
    }
  });

  return true;
}


function buildFreeHelperRenderSpec(labelModel, printerConfig = {}) {
  if (normalizeFreePrintMode(labelModel?.printLayoutMode) !== FREE_PRINT_LAYOUT_MODE) {
    return null;
  }

  const width = Number(printerConfig.labelWidth || labelModel.labelWidth || 100);
  const height = Number(printerConfig.labelHeight || labelModel.labelHeight || 40);
  const dpi = Number(printerConfig.dpi || 203);
  const dotsPerMm = dpi / 25.4;
  const sourceElements = getFreePrintElements(labelModel);

  if (!sourceElements.length) {
    const error = new Error('O layout personalizado nao possui elementos salvos.');
    error.code = 'FREE_LABEL_LAYOUT_EMPTY';
    throw error;
  }

  const elements = buildFreePrintFlow(labelModel, sourceElements, width, height);
  validateFreePrintElements(elements, width, height);

  const renderElements = elements
    .map((element) => {
      if (element.type === 'logo') {
        return {
          id: element.id,
          type: 'logo',
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          logoUrl: String(labelModel?.logoUrl || '').trim(),
          fallback: sanitizeTsplText(labelModel?.logoFallback || 'EV')
        };
      }

      if (element.type === 'title' || element.type === 'field') {
        const text = resolveFreePrintText(labelModel, element);
        return {
          id: element.id,
          type: element.type,
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          fontSizeMm: Number(element.fontSizeMm || (element.type === 'title' ? 2.8 : 2.2)),
          alignY: FREE_PRINT_ALIGNMENTS.has(element.alignY)
            ? element.alignY
            : (element.type === 'title' ? 'center' : 'start'),
          alignX: FREE_PRINT_ALIGNMENTS.has(element.alignX)
            ? element.alignX
            : 'start',
          label: text.showLabel ? String(text.label || '') : '',
          value: wrapFreeBitmapText(
            text.value,
            element.width,
            element.fontSizeMm,
            3
          ),
          showLabel: Boolean(text.showLabel)
        };
      }

      if (element.type === 'qr') {
        const qrValue = normalizePublicQrUrl(labelModel?.activeQrcodeValue || '');
        if (!qrValue) return null;

        const regionMm = Math.max(12, Math.min(element.width, element.height, 30));
        const matrixAreaMm = Math.max(8, regionMm - 2);
        const qr = buildQrBitmap(qrValue, { dotsPerMm, regionMm, matrixAreaMm });
        const regionX = Math.round(element.x * dotsPerMm);
        const regionY = Math.round(element.y * dotsPerMm);
        const elementWidthDots = Math.round(element.width * dotsPerMm);
        const elementHeightDots = Math.round(element.height * dotsPerMm);
        const regionOffsetX = Math.max(0, Math.floor((elementWidthDots - qr.regionDots) / 2));
        const regionOffsetY = Math.max(0, Math.floor((elementHeightDots - qr.regionDots) / 2));
        const bitmapX = regionX + regionOffsetX + qr.offsetDots;
        const bitmapY = regionY + regionOffsetY + qr.offsetDots;

        return {
          id: element.id,
          type: 'qr',
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          clearRegion: {
            xDots: regionX,
            yDots: regionY,
            widthDots: elementWidthDots,
            heightDots: elementHeightDots
          },
          bitmap: {
            xDots: bitmapX,
            yDots: bitmapY,
            widthBytes: qr.widthBytes,
            widthDots: qr.packedWidthDots,
            heightDots: qr.bitmapHeight,
            dataBase64: qr.bitmap.toString('base64')
          },
          diagnostics: {
            moduleCount: qr.moduleCount,
            moduleDots: qr.moduleDots,
            quietZoneModules: 4,
            physicalWidthMm: qr.packedPhysicalWidthMm,
            physicalHeightMm: qr.physicalHeightMm
          }
        };
      }

      return null;
    })
    .filter(Boolean);

  return {
    version: 1,
    mode: 'FREE_BITMAP_V1',
    widthMm: width,
    heightMm: height,
    dpi,
    gapMm: Number(printerConfig.gapMm || 3),
    speed: ({ low: 2, normal: 4, high: 6 })[printerConfig.speed] || 4,
    density: Math.min(15, Math.max(1, Number(printerConfig.density || 8))),
    copies: Math.max(1, Number(printerConfig.copies || 1)),
    offsetHorizontal: Number(printerConfig.offsetHorizontal || 0),
    offsetVertical: Number(printerConfig.offsetVertical || 0),
    elements: renderElements,
    diagnostics: {
      requestedMode: FREE_PRINT_LAYOUT_MODE,
      renderedMode: 'FREE_BITMAP_V1',
      elementCount: renderElements.length,
      qrStatus: labelModel?.qrStatus || null,
      layoutHasQr: sourceElements.some((element) => element.type === 'qr'),
      autoAdjustedCount: elements.filter((element) => element.autoAdjusted).length
    }
  };
}

// Impressao pelo driver do Windows (qualquer impressora): sempre gera a imagem da etiqueta.
// Com layout personalizado usa o proprio layout; no layout padrao monta um equivalente:
// nome do evento em cima, campos empilhados e QR Code a direita.
function buildDriverLegacyElements(labelModel, width, height) {
  const hasQr = Boolean(normalizePublicQrUrl(labelModel?.activeQrcodeValue || ''));
  const qrSize = hasQr ? Math.max(14, Math.min(height - 4, 26, width * 0.32)) : 0;
  const textWidth = Math.max(20, width - 4 - (hasQr ? qrSize + 4 : 0));
  const elements = [];
  let y = 2;
  const showLogo = labelModel?.header?.showLogo !== false && Boolean(String(labelModel?.logoUrl || '').trim());
  const logoWidth = showLogo ? 22 : 0;
  if (showLogo) {
    elements.push({ id: 'drv-logo', type: 'logo', x: 2, y, width: logoWidth, height: 9 });
  }
  if (labelModel?.event && labelModel?.header?.showEventName !== false) {
    const titleX = showLogo ? logoWidth + 4 : 2;
    elements.push({ id: 'drv-title', type: 'title', x: titleX, y, width: Math.max(16, textWidth - (titleX - 2)), height: 9, fontSizeMm: 3, alignY: 'center', alignX: 'start' });
  }
  if (showLogo || (labelModel?.event && labelModel?.header?.showEventName !== false)) y += 11;
  const fields = Array.isArray(labelModel?.visibleFields) ? labelModel.visibleFields : [];
  fields.forEach((field, index) => {
    const fieldKey = String(field?.fieldId || field?.key || '').trim();
    if (!fieldKey || !String(field?.value || '').trim()) return;
    const fontSizeMm = index === 0 ? 4 : 2.6;
    const lineHeight = index === 0 ? 9 : (field?.showLabel === false ? 5 : 8);
    if (y + lineHeight > height - 1.5) return;
    elements.push({ id: `drv-field-${index}`, type: 'field', fieldKey, label: field?.label || '', x: 2, y, width: textWidth, height: lineHeight, fontSizeMm, alignY: 'start', alignX: 'start' });
    y += lineHeight + 1;
  });
  if (hasQr) {
    elements.push({ id: 'drv-qr', type: 'qr', x: width - qrSize - 2, y: Math.max(1, (height - qrSize) / 2), width: qrSize, height: qrSize });
  }
  return elements;
}

function buildDriverHelperRenderSpec(labelModel, printerConfig = {}) {
  const driverConfig = { ...printerConfig, dpi: 300 };
  const usesFreeLayout = normalizeFreePrintMode(labelModel?.printLayoutMode) === FREE_PRINT_LAYOUT_MODE
    && getFreePrintElements(labelModel).length > 0;
  const width = Number(printerConfig.labelWidth || labelModel?.labelWidth || 100);
  const height = Number(printerConfig.labelHeight || labelModel?.labelHeight || 40);
  const model = usesFreeLayout
    ? labelModel
    : {
        ...labelModel,
        printLayoutMode: FREE_PRINT_LAYOUT_MODE,
        editorLayout: { enabled: true, elements: buildDriverLegacyElements(labelModel, width, height) }
      };
  const spec = buildFreeHelperRenderSpec(model, driverConfig);
  return {
    ...spec,
    output: 'windows-driver',
    diagnostics: {
      ...spec.diagnostics,
      driverSource: usesFreeLayout ? 'FREE' : 'LEGACY',
      qrStatus: labelModel?.qrStatus || (normalizePublicQrUrl(labelModel?.activeQrcodeValue || '') ? 'ok' : 'disabled')
    }
  };
}

function buildTsplFreeLabelPayload(labelModel, printerConfig = {}) {
  const width = Number(printerConfig.labelWidth || labelModel.labelWidth || 100);
  const height = Number(printerConfig.labelHeight || labelModel.labelHeight || 40);
  const dpi = Number(printerConfig.dpi || 203);
  const dotsPerMm = dpi / 25.4;
  const speed = ({ low: 2, normal: 4, high: 6 })[printerConfig.speed] || 4;
  const density = Math.min(15, Math.max(1, Number(printerConfig.density || 8)));
  const offsetX = Math.round(dotsPerMm * Number(printerConfig.offsetHorizontal || 0));
  const offsetY = Math.round(dotsPerMm * Number(printerConfig.offsetVertical || 0));
  const rotation = ({ portrait: 90, landscape: 0, 180: 180, 270: 270 })[String(printerConfig.orientation || 'landscape')] ?? 0;

  if (rotation !== 0) {
    const error = new Error('O layout personalizado TSPL esta homologado inicialmente apenas para orientacao paisagem.');
    error.code = 'FREE_LABEL_ORIENTATION_UNSUPPORTED';
    throw error;
  }

  const sourceElements = getFreePrintElements(labelModel);
  if (!sourceElements.length) {
    const error = new Error('O layout personalizado nao possui elementos salvos.');
    error.code = 'FREE_LABEL_LAYOUT_EMPTY';
    throw error;
  }

  const elements = buildFreePrintFlow(labelModel, sourceElements, width, height);
  validateFreePrintElements(elements, width, height);

  const lines = [
    `SIZE ${width} mm, ${height} mm`,
    `GAP ${Number(printerConfig.gapMm || 3)} mm, 0 mm`,
    `SPEED ${speed}`,
    `DENSITY ${density}`,
    `REFERENCE ${offsetX},${offsetY}`,
    'DIRECTION 1',
    'CLS'
  ];
  let qrDiagnostics = null;

  elements.forEach((element) => {
    if (element.type === 'logo') {
      const x = Math.round(element.x * dotsPerMm);
      const y = Math.round(element.y * dotsPerMm);
      const widthDots = Math.round(element.width * dotsPerMm);
      const heightDots = Math.round(element.height * dotsPerMm);
      const initials = sanitizeTsplText(labelModel.logoFallback || 'EV');
      const textY = y + Math.max(2, Math.floor((heightDots - TSPL_FONTS.compact.height) / 2));
      lines.push(
        `BOX ${x},${y},${x + widthDots},${y + heightDots},2`,
        `TEXT ${x + 5},${textY},"0",${rotation},1,1,"${initials}"`
      );
      return;
    }

    if (element.type === 'title' || element.type === 'field') {
      lines.push(...renderFreeTsplTextBlock({ labelModel, element, dotsPerMm, rotation }));
      return;
    }

    if (element.type === 'qr') {
      const qrValue = normalizePublicQrUrl(labelModel.activeQrcodeValue || '');
      if (!qrValue) return;

      const regionMm = Math.max(12, Math.min(element.width, element.height, 30));
      const matrixAreaMm = Math.max(8, regionMm - 2);
      const qr = buildQrBitmap(qrValue, { dotsPerMm, regionMm, matrixAreaMm });
      const regionX = Math.round(element.x * dotsPerMm);
      const regionY = Math.round(element.y * dotsPerMm);
      const elementWidthDots = Math.round(element.width * dotsPerMm);
      const elementHeightDots = Math.round(element.height * dotsPerMm);
      const commandX = regionX
        + Math.max(0, Math.floor((elementWidthDots - qr.regionDots) / 2))
        + qr.offsetDots;
      const commandY = regionY
        + Math.max(0, Math.floor((elementHeightDots - qr.regionDots) / 2))
        + qr.offsetDots;

      lines.push(Buffer.concat([
        Buffer.from(
          `BITMAP ${commandX},${commandY},${qr.widthBytes},${qr.bitmapHeight},${BITMAP_MODE},`,
          'ascii'
        ),
        qr.bitmap
      ]));

      qrDiagnostics = {
        contentLength: qr.contentLength,
        errorCorrection: qr.errorCorrection,
        estimatedQrVersion: qr.estimatedVersion,
        moduleCount: qr.moduleCount,
        maskPattern: qr.maskPattern,
        moduleDots: qr.moduleDots,
        renderedQrDots: qr.bitmapWidth,
        quietZoneDots: qr.quietZoneDots,
        quietZoneModules: 4,
        bitmapWidth: qr.packedWidthDots,
        bitmapHeight: qr.bitmapHeight,
        physicalWidthMm: qr.packedPhysicalWidthMm,
        physicalHeightMm: qr.physicalHeightMm,
        qrX: commandX,
        qrY: commandY,
        commandSummary: `BITMAP x=${commandX},y=${commandY},WIDTH_BYTES=${qr.widthBytes},HEIGHT=${qr.bitmapHeight},MODE=0`
      };
    }
  });

  lines.push('PRINT 1,1');
  const buffer = buildTsplBuffer(lines);
  buffer.qrDiagnostics = qrDiagnostics;
  buffer.layoutDiagnostics = {
    requestedMode: FREE_PRINT_LAYOUT_MODE,
    renderedMode: FREE_PRINT_LAYOUT_MODE,
    fallback: false,
    elementCount: elements.length,
    autoAdjustedCount: elements.filter((element) => element.autoAdjusted).length,
    widthMm: width,
    heightMm: height
  };

  console.info('[LABEL_FREE_LAYOUT_RENDERED]', buffer.layoutDiagnostics);
  return buffer;
}

function buildTsplLabelPayload(labelModel, printerConfig = {}) {
  const requestedMode = normalizeFreePrintMode(labelModel?.printLayoutMode);

  if (requestedMode === FREE_PRINT_LAYOUT_MODE) {
    try {
      return buildTsplFreeLabelPayload(labelModel, printerConfig);
    } catch (error) {
      console.warn('[LABEL_FREE_LAYOUT_FALLBACK]', {
        code: error?.code || 'FREE_LABEL_RENDER_FAILED',
        message: error?.message || 'Falha ao renderizar layout personalizado.'
      });

      const fallbackBuffer = buildTsplLegacyLabelPayload(labelModel, printerConfig);
      fallbackBuffer.layoutDiagnostics = {
        requestedMode: FREE_PRINT_LAYOUT_MODE,
        renderedMode: 'LEGACY',
        fallback: true,
        reasonCode: error?.code || 'FREE_LABEL_RENDER_FAILED',
        reason: error?.message || 'Falha ao renderizar layout personalizado.'
      };
      return fallbackBuffer;
    }
  }

  const legacyBuffer = buildTsplLegacyLabelPayload(labelModel, printerConfig);
  legacyBuffer.layoutDiagnostics = {
    requestedMode: 'LEGACY',
    renderedMode: 'LEGACY',
    fallback: false
  };
  return legacyBuffer;
}

module.exports = {
  buildLabelModel,
  buildTsplLabelPayload,
  buildFreeHelperRenderSpec,
  buildDriverHelperRenderSpec,
  buildTsplMinimalTestPayload,
  buildTsplTestPayload,
  buildWhatsAppUrl,
  normalizeWhatsappNumber,
  resolveWhatsappQr,
  buildTsplLayoutTree,
  calculateSecondaryFieldPlacements,
  normalizePublicQrUrl,
  sanitizeTsplText,
  validateTsplLayoutTree
  ,
  resolveConfiguredLabelFields,
  resolveParticipantFieldValue,
  extractAvailableFormFields,
  resolveAutomaticLabelFields
};
