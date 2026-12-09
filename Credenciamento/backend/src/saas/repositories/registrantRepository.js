const prisma = require('../../shared/database/prisma');
const {
  buildRegistrantEntries,
  extractRegistrantIdentity,
  normalizeDocumentKey
} = require('../utils/registrantData');

// Comparacoes de busca: somente digitos, exceto CNPJ alfanumerico (mantem letras).
const normalizeDigits = normalizeDocumentKey;

const PRIORITY_LOOKUP_KEYS = new Set([
  'cpf',
  'cnpj',
  'documento',
  'document',
  'telefone',
  'celular',
  'whatsapp',
  'phone',
  'codigo',
  'code',
  'email',
  'e-mail'
]);

const normalizeText = (value) => String(value || '').trim().toLowerCase();


const DOCUMENT_FIELD_ALIASES = new Set(['cpf', 'cnpj', 'documento', 'document']);
const PHONE_FIELD_ALIASES = new Set(['telefone', 'celular', 'whatsapp', 'phone', 'telephone']);

function fieldReferenceMatches(entry, { fieldId, fieldKey }) {
  const normalizedFieldId = normalizeText(fieldId);
  const normalizedFieldKey = normalizeText(fieldKey);
  const entryFieldId = normalizeText(entry?.fieldId);
  const entryKey = normalizeText(entry?.key);

  if (normalizedFieldId && entryFieldId && normalizedFieldId === entryFieldId) {
    return true;
  }

  return Boolean(normalizedFieldKey && entryKey && normalizedFieldKey === entryKey);
}

function scoreRegistrantLookupField(registrant, lookupValue, { fieldId = '', fieldKey = '' } = {}) {
  const normalizedDigitsLookup = normalizeDigits(lookupValue);

  if (!normalizedDigitsLookup) {
    return null;
  }

  const normalizedFieldKey = normalizeText(fieldKey);
  const candidates = [];

  if (DOCUMENT_FIELD_ALIASES.has(normalizedFieldKey) && registrant?.document) {
    candidates.push({ key: 'document', fieldId: '', value: registrant.document });
  }

  if (PHONE_FIELD_ALIASES.has(normalizedFieldKey) && registrant?.phone) {
    candidates.push({ key: 'phone', fieldId: '', value: registrant.phone });
  }

  const normalizedJson = isPlainObject(registrant?.normalizedJson) ? registrant.normalizedJson : {};
  Object.entries(normalizedJson).forEach(([key, value]) => {
    if (normalizedFieldKey && normalizeText(key) === normalizedFieldKey) {
      candidates.push({ key, fieldId: '', value });
    }
  });

  const entries = buildRegistrantEntries({
    dataJson: registrant?.dataJson,
    form: registrant?.form
  });

  entries
    .filter((entry) => fieldReferenceMatches(entry, { fieldId, fieldKey }))
    .forEach((entry) => candidates.push(entry));

  const matched = candidates.find((candidate) => {
    const candidateDigits = normalizeDigits(candidate?.value);
    return candidateDigits && candidateDigits === normalizedDigitsLookup;
  });

  if (!matched) {
    return null;
  }

  return {
    registrant,
    score: 500,
    matchedBy: normalizeText(matched.key || fieldKey) || 'configured_search_field',
    matchedFieldId: matched.fieldId || fieldId || null,
    matchedValue: matched.value
  };
}

function normalizeLookupFields(fields = []) {
  const seen = new Set();

  return (Array.isArray(fields) ? fields : [])
    .map((field) => ({
      fieldId: String(field?.fieldId || '').trim(),
      fieldKey: String(field?.fieldKey || field?.key || '').trim()
    }))
    .filter((field) => {
      const identity = field.fieldId
        ? `id:${normalizeText(field.fieldId)}`
        : `key:${normalizeText(field.fieldKey)}`;

      if ((!field.fieldId && !field.fieldKey) || seen.has(identity)) {
        return false;
      }

      seen.add(identity);
      return true;
    });
}

function buildDatabaseLookupClauses(fields, lookupValue) {
  const normalizedLookup = normalizeDigits(lookupValue);

  if (!normalizedLookup) {
    return [];
  }

  const clauses = [];
  const clauseKeys = new Set();

  const pushClause = (key, clause) => {
    if (clauseKeys.has(key)) return;
    clauseKeys.add(key);
    clauses.push(clause);
  };

  normalizeLookupFields(fields).forEach((field) => {
    const normalizedKey = normalizeText(field.fieldKey);

    if (normalizedKey === 'cpf') {
      pushClause('cpf', { cpf: normalizedLookup });
    }

    if (normalizedKey === 'cnpj') {
      pushClause('cnpj', { cnpj: normalizedLookup });
    }

    if (DOCUMENT_FIELD_ALIASES.has(normalizedKey)) {
      pushClause('document', { document: normalizedLookup });
    }

    if (PHONE_FIELD_ALIASES.has(normalizedKey)) {
      pushClause('phone', { phone: normalizedLookup });
    }

    if (field.fieldKey) {
      pushClause(`json:${field.fieldKey}`, {
        normalizedJson: {
          path: [field.fieldKey],
          equals: normalizedLookup
        }
      });
    }
  });

  return clauses;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const scoreRegistrantLookup = (registrant, lookupValue) => {
  const normalizedLookup = normalizeText(lookupValue);
  const normalizedDigitsLookup = normalizeDigits(lookupValue);

  if (!normalizedLookup && !normalizedDigitsLookup) {
    return null;
  }

  if (normalizedLookup && normalizedLookup === normalizeText(registrant.publicId)) {
    return { registrant, score: 400, matchedBy: 'public_id' };
  }

  if (normalizedLookup && normalizedLookup === normalizeText(registrant.checkinToken)) {
    return { registrant, score: 380, matchedBy: 'checkin_token' };
  }

  let bestMatch = null;

  const directCandidates = [
    { key: 'document', value: registrant?.document, priority: 360, digitsOnly: true },
    { key: 'phone', value: registrant?.phone, priority: 340, digitsOnly: true },
    { key: 'email', value: registrant?.email, priority: 330 },
    { key: 'name', value: registrant?.name, priority: 260 },
    { key: 'company', value: registrant?.company, priority: 220 },
    { key: 'city', value: registrant?.city, priority: 210 }
  ];

  directCandidates.forEach(({ key, value, priority, digitsOnly = false }) => {
    if (value === undefined || value === null) {
      return;
    }

    const normalizedValue = normalizeText(value);
    const normalizedDigitsValue = normalizeDigits(value);
    let score = 0;

    if (!digitsOnly && normalizedLookup && normalizedValue && normalizedLookup === normalizedValue) {
      score = priority;
    } else if (
      normalizedDigitsLookup
      && normalizedDigitsValue
      && normalizedDigitsLookup === normalizedDigitsValue
    ) {
      score = priority;
    }

    if (!score) {
      return;
    }

    if (!bestMatch || score > bestMatch.score) {
      bestMatch = {
        registrant,
        score,
        matchedBy: key,
        matchedValue: value
      };
    }
  });

  const normalizedJson = isPlainObject(registrant?.normalizedJson) ? registrant.normalizedJson : {};

  Object.entries(normalizedJson).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }

    const normalizedKey = normalizeText(key);
    const normalizedValue = normalizeText(value);
    const normalizedDigitsValue = normalizeDigits(value);
    const isPriorityKey = PRIORITY_LOOKUP_KEYS.has(normalizedKey);

    let score = 0;

    if (normalizedLookup && normalizedValue && normalizedLookup === normalizedValue) {
      score = isPriorityKey ? 320 : 240;
    } else if (
      normalizedDigitsLookup
      && normalizedDigitsValue
      && normalizedDigitsLookup === normalizedDigitsValue
    ) {
      score = isPriorityKey ? 300 : 220;
    }

    if (!score) {
      return;
    }

    if (!bestMatch || score > bestMatch.score) {
      bestMatch = {
        registrant,
        score,
        matchedBy: normalizedKey,
        matchedValue: value
      };
    }
  });

  const entries = buildRegistrantEntries({
    dataJson: registrant?.dataJson,
    form: registrant?.form
  });

  entries.forEach((entry) => {
    if (entry?.value === undefined || entry?.value === null) {
      return;
    }

    const normalizedKey = normalizeText(entry.key);
    const normalizedValue = normalizeText(entry.value);
    const normalizedDigitsValue = normalizeDigits(entry.value);
    const isPriorityKey = PRIORITY_LOOKUP_KEYS.has(normalizedKey);

    let score = 0;

    if (normalizedLookup && normalizedValue && normalizedLookup === normalizedValue) {
      score = isPriorityKey ? 280 : 210;
    } else if (
      normalizedDigitsLookup
      && normalizedDigitsValue
      && normalizedDigitsLookup === normalizedDigitsValue
    ) {
      score = isPriorityKey ? 260 : 200;
    }

    if (!score) {
      return;
    }

    if (!bestMatch || score > bestMatch.score) {
      bestMatch = {
        registrant,
        score,
        matchedBy: normalizedKey,
        matchedValue: entry.value
      };
    }
  });

  return bestMatch;
};

class RegistrantRepository {
  async findLatestByEventIdAndTenantId(eventId, tenantId) {
    return prisma.registrant.findFirst({
      where: { eventId, tenantId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      include: {
        form: true,
        checkins: {
          where: { deletedAt: null },
          orderBy: { checkedInAt: 'desc' },
          take: 1
        }
      }
    });
  }

  async create(data) {
    return prisma.registrant.create({
      data
    });
  }

  async findByPublicIdAndTenantId(publicId, tenantId) {
    return prisma.registrant.findFirst({
      where: {
        publicId,
        tenantId,
        deletedAt: null
      },
      include: {
        event: true,
        form: true,
        checkins: {
          where: {
            deletedAt: null
          },
          orderBy: {
            checkedInAt: 'desc'
          }
        }
      }
    });
  }

  async findByCheckinCredentials({ participantPublicId, securityToken, eventId, tenantId }) {
    return prisma.registrant.findFirst({
      where: {
        publicId: participantPublicId,
        checkinToken: securityToken,
        eventId,
        tenantId,
        deletedAt: null
      },
      include: {
        event: true,
        form: true,
        checkins: {
          where: {
            deletedAt: null
          },
          orderBy: {
            checkedInAt: 'desc'
          }
        }
      }
    });
  }

  async findByCheckinToken({ securityToken, eventId, tenantId }) {
    return prisma.registrant.findFirst({
      where: {
        checkinToken: securityToken,
        eventId,
        tenantId,
        deletedAt: null
      },
      include: {
        event: true,
        form: true,
        checkins: {
          where: {
            deletedAt: null
          },
          orderBy: {
            checkedInAt: 'desc'
          }
        }
      }
    });
  }

  async countActiveByEventId(eventId) {
    return prisma.registrant.count({
      where: {
        eventId,
        deletedAt: null
      }
    });
  }

  async existsByEventId(eventId) {
    const count = await prisma.registrant.count({
      where: {
        eventId,
        deletedAt: null
      }
    });

    return count > 0;
  }


  async findMatchesByLookupFields({
    eventId,
    tenantId,
    lookupValue,
    fields = []
  }) {
    const normalizedFields = normalizeLookupFields(fields);
    const lookupDigits = normalizeDigits(lookupValue);
    const lookupClauses = buildDatabaseLookupClauses(normalizedFields, lookupDigits);

    if (!lookupDigits || !normalizedFields.length || !lookupClauses.length) {
      return [];
    }

    const registrants = await prisma.registrant.findMany({
      where: {
        eventId,
        tenantId,
        deletedAt: null,
        OR: lookupClauses
      },
      include: {
        event: true,
        form: true,
        checkins: {
          where: {
            deletedAt: null
          },
          orderBy: {
            checkedInAt: 'desc'
          }
        }
      }
    });

    return registrants
      .map((registrant) => {
        let bestMatch = null;

        normalizedFields.forEach((field) => {
          const match = scoreRegistrantLookupField(registrant, lookupDigits, field);
          if (match && (!bestMatch || match.score > bestMatch.score)) {
            bestMatch = match;
          }
        });

        return bestMatch;
      })
      .filter(Boolean)
      .sort((left, right) => right.score - left.score);
  }

  async findMatchesByLookupField({
    eventId,
    tenantId,
    lookupValue,
    fieldId = '',
    fieldKey = ''
  }) {
    return this.findMatchesByLookupFields({
      eventId,
      tenantId,
      lookupValue,
      fields: [{ fieldId, fieldKey }]
    });
  }

  async findMatchesByLookupValue({ eventId, tenantId, lookupValue }) {
    const registrants = await prisma.registrant.findMany({
      where: {
        eventId,
        tenantId,
        deletedAt: null
      },
      include: {
        event: true,
        form: true,
        checkins: {
          where: {
            deletedAt: null
          },
          orderBy: {
            checkedInAt: 'desc'
          }
        }
      }
    });

    return registrants
      .map((registrant) => scoreRegistrantLookup(registrant, lookupValue))
      .filter(Boolean)
      .sort((left, right) => right.score - left.score);
  }

  extractIdentity(registrant) {
    return extractRegistrantIdentity({
      dataJson: registrant?.dataJson,
      normalizedJson: registrant?.normalizedJson,
      form: registrant?.form
    });
  }
}

module.exports = new RegistrantRepository();
