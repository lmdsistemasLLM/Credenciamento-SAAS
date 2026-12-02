const { buildRegistrantEntries } = require('../utils/registrantData');
const { extractAvailableFormFields } = require('./labelBuilder');

const EVENT_FIELD_CONTRACT = Object.freeze([
  { key: 'name', label: 'Nome do evento', dataType: 'text' },
  { key: 'startsAt', label: 'Início do evento', dataType: 'datetime' },
  { key: 'endsAt', label: 'Fim do evento', dataType: 'datetime' },
  { key: 'addressLine', label: 'Local do evento', dataType: 'text' },
  { key: 'addressNumber', label: 'Número do local', dataType: 'text' },
  { key: 'district', label: 'Bairro do evento', dataType: 'text' },
  { key: 'city', label: 'Cidade do evento', dataType: 'text' },
  { key: 'state', label: 'Estado do evento', dataType: 'text' },
  { key: 'onlineUrl', label: 'Link do evento', dataType: 'text' }
]);

const SYSTEM_FIELD_CONTRACT = Object.freeze([
  { key: 'registrationPublicId', label: 'Código da inscrição', dataType: 'text' },
  { key: 'registeredAt', label: 'Data da inscrição', dataType: 'datetime' },
  { key: 'checkedInAt', label: 'Data do check-in', dataType: 'datetime' }
]);

function hasValue(value) {
  return value !== null && value !== undefined && value !== '';
}

function humanizeKey(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (letter) => letter.toUpperCase());
}

function inferDataType(value, fallback = 'text') {
  if (value instanceof Date) return 'datetime';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  return fallback;
}

function normalizeFormStructureItems(form) {
  const structure = form?.structureJson;
  if (Array.isArray(structure)) return structure.filter(Boolean);
  if (structure && typeof structure === 'object' && Array.isArray(structure.items)) {
    return structure.items.filter(Boolean);
  }
  return [];
}

function findRawFormItem(forms, field) {
  const fieldId = String(field?.fieldId || '').trim();
  const fieldKey = String(field?.key || '').trim().toLowerCase();

  for (const form of forms) {
    const item = normalizeFormStructureItems(form).find((candidate) => {
      if (!candidate || typeof candidate !== 'object') return false;
      const candidateId = String(candidate.id || candidate.publicId || '').trim();
      const candidateKey = String(candidate.name || candidate.key || candidate.fieldKey || '').trim().toLowerCase();
      return Boolean(
        (fieldId && candidateId && fieldId === candidateId)
        || (fieldKey && candidateKey && fieldKey === candidateKey)
      );
    });

    if (item) return item;
  }

  return null;
}

function resolveAvailableLabelFields({ event, forms = [], registration = null }) {
  const formFields = forms
    .flatMap(extractAvailableFormFields)
    .map((field) => {
      const rawItem = findRawFormItem(forms, field);

      return {
        id: `form:${field.fieldId || field.key}`,
        fieldId: field.fieldId || null,
        key: field.key,
        label: field.label,
        source: 'form',
        dataType: rawItem?.type || field.dataType || 'text',
        numericOnly: typeof rawItem?.numericOnly === 'boolean' ? rawItem.numericOnly : undefined,
        order: field.order,
        available: true
      };
    });
  const formKeys = new Set(formFields.map((field) => String(field.key).toLowerCase()));
  const registrationEntries = registration
    ? buildRegistrantEntries({ dataJson: registration.dataJson, form: registration.form })
    : [];
  const registrationSources = {
    ...(registration?.normalizedJson && typeof registration.normalizedJson === 'object'
      ? registration.normalizedJson
      : {}),
    ...(registration?.dataJson?.normalized && typeof registration.dataJson.normalized === 'object'
      ? registration.dataJson.normalized
      : {})
  };

  registrationEntries.forEach((entry) => {
    if (entry?.key && !Object.prototype.hasOwnProperty.call(registrationSources, entry.key)) {
      registrationSources[entry.key] = entry.value;
    }
  });

  const registrationFields = Object.entries(registrationSources)
    .filter(([key]) => !formKeys.has(String(key).toLowerCase()))
    .map(([key, value], index) => {
      const entry = registrationEntries.find((candidate) => (
        String(candidate?.key || '').toLowerCase() === String(key).toLowerCase()
      ));
      return {
        id: `registration:${key}`,
        fieldId: entry?.fieldId || null,
        key: `registration.${key}`,
        label: entry?.label || humanizeKey(key),
        source: 'registration',
        dataType: entry?.type || inferDataType(value),
        order: index,
        available: true
      };
    });

  const eventFields = EVENT_FIELD_CONTRACT
    .filter((descriptor) => hasValue(event?.[descriptor.key]))
    .map((descriptor, index) => ({
      id: `event:${descriptor.key}`,
      fieldId: `event:${descriptor.key}`,
      key: `event.${descriptor.key}`,
      label: descriptor.label,
      source: 'event',
      dataType: descriptor.dataType,
      order: index,
      available: true
    }));
  const latestCheckin = Array.isArray(registration?.checkins) ? registration.checkins[0] : null;
  const systemValues = {
    registrationPublicId: registration?.publicId,
    registeredAt: registration?.registeredAt,
    checkedInAt: latestCheckin?.checkedInAt
  };
  const systemFields = SYSTEM_FIELD_CONTRACT
    .filter((descriptor) => hasValue(systemValues[descriptor.key]))
    .map((descriptor, index) => ({
      id: `system:${descriptor.key}`,
      fieldId: `system:${descriptor.key}`,
      key: `system.${descriptor.key}`,
      label: descriptor.label,
      source: 'system',
      dataType: descriptor.dataType,
      order: index,
      available: true
    }));

  return [...formFields, ...registrationFields, ...eventFields, ...systemFields];
}

module.exports = {
  resolveAvailableLabelFields
};
