const { NotFoundError, BusinessRuleError } = require('../../shared/errors');
const reportRepository = require('../repositories/reportRepository');
const { normalizeFormItems, buildRegistrantEntries } = require('../utils/registrantData');
const { formatarDocumento } = require('../../shared/documents/documento');

const STRUCTURAL_TYPES = new Set(['section', 'title', 'subtitle', 'separator']);
const STANDARD_FIELDS = [
  ['name', 'Nome completo'], ['cpf', 'CPF'], ['email', 'E-mail'], ['phone', 'Telefone'],
  ['company', 'Empresa'], ['city', 'Cidade'], ['state', 'Estado'],
  ['registeredAt', 'Data da inscricao'], ['status', 'Status da inscricao'],
  ['checkinAt', 'Data do check-in'], ['checkinStatus', 'Status do check-in'],
  ['participantCode', 'Codigo do participante'],
  ['cnpj', 'CNPJ']
].map(([key, label]) => ({ key, label, kind: 'standard', section: 'Dados do credenciamento' }));

function buildAvailableFields(form) {
  let section = 'Campos personalizados';
  const custom = normalizeFormItems(form?.structureJson).flatMap((item, index) => {
    if (item?.type === 'section' || item?.type === 'title') {
      section = item.title || item.label || item.content || section;
      return [];
    }
    if (!item || STRUCTURAL_TYPES.has(item.type) || item.visible === false || item.hidden) return [];
    const sourceKey = item.name || item.id || `field_${index + 1}`;
    return [{
      key: `custom:${sourceKey}`,
      sourceKey,
      label: item.label || item.title || sourceKey,
      kind: 'custom',
      section
    }];
  });

  return [...STANDARD_FIELDS, ...custom];
}

function serializeValue(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) return value.map(serializeValue).filter(Boolean).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const DOCUMENT_FIELD_TYPES = new Set(['cpf', 'cnpj', 'cpf_cnpj', 'document', 'documento']);

// CPF sai como 000.000.000-00 e CNPJ (numerico ou com letras) como XX.XXX.XXX/XXXX-00.
function formatDocumentValue(value) {
  if (value === undefined || value === null || value === '') return value;
  if (Array.isArray(value)) return value.map(formatDocumentValue);
  return typeof value === 'object' ? value : formatarDocumento(value);
}

function buildRow(registrant, selectedFields) {
  const entries = buildRegistrantEntries({ dataJson: registrant.dataJson, form: registrant.form });
  const customValues = new Map(entries.map((entry) => [
    String(entry.key),
    DOCUMENT_FIELD_TYPES.has(String(entry.type || '').toLowerCase()) ? formatDocumentValue(entry.value) : entry.value
  ]));
  const latestCheckin = registrant.checkins?.[0] || null;
  const standard = {
    name: registrant.name, cpf: formatDocumentValue(registrant.cpf), cnpj: formatDocumentValue(registrant.cnpj), email: registrant.email, phone: registrant.phone,
    company: registrant.company, city: registrant.city, state: registrant.state,
    registeredAt: registrant.registeredAt, status: registrant.status,
    checkinAt: latestCheckin?.checkedInAt || null,
    checkinStatus: latestCheckin ? 'Realizado' : 'Pendente',
    participantCode: registrant.publicId
  };

  return Object.fromEntries(selectedFields.map((field) => [
    field.key,
    serializeValue(field.kind === 'custom' ? customValues.get(field.sourceKey) : standard[field.key])
  ]));
}

function normalizeFilters(query) {
  return {
    search: query.search || '',
    registrationStatus: query.registrationStatus || '',
    checkinStatus: query.checkinStatus || 'all',
    registeredFrom: query.registeredFrom,
    registeredTo: query.registeredTo
  };
}

function escapeCsv(value) {
  const text = String(value ?? '');
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

class ReportService {
  async getContext({ tenant, eventPublicId }) {
    const event = await reportRepository.findEventWithForm({ tenantId: tenant.id, eventPublicId });
    if (!event) throw new NotFoundError('Evento nao encontrado para este tenant.');
    const fields = buildAvailableFields(event.forms?.[0]);
    return {
      event: { id: event.publicId, name: event.name, status: event.status },
      fields,
      defaultFields: fields.slice(0, 8).map((field) => field.key)
    };
  }

  async preview({ tenant, eventPublicId, query }) {
    const context = await this.getContext({ tenant, eventPublicId });
    const requested = String(query.fields || '').split(',').map((value) => value.trim()).filter(Boolean);
    const selectedFields = context.fields.filter((field) => (requested.length ? requested : context.defaultFields).includes(field.key));
    const { items, total } = await reportRepository.findPaginated({
      tenantId: tenant.id,
      eventId: (await reportRepository.findEventWithForm({ tenantId: tenant.id, eventPublicId })).id,
      filters: normalizeFilters(query), page: query.page, limit: query.limit,
      sortBy: query.sortBy, sortOrder: query.sortOrder
    });
    return { context, selectedFields, rows: items.map((item) => buildRow(item, selectedFields)), total };
  }

  async exportCsv({ tenant, eventPublicId, payload }) {
    const event = await reportRepository.findEventWithForm({ tenantId: tenant.id, eventPublicId });
    if (!event) throw new NotFoundError('Evento nao encontrado para este tenant.');
    const available = buildAvailableFields(event.forms?.[0]);
    const selectedFields = payload.fields.map((key) => available.find((field) => field.key === key)).filter(Boolean);
    if (!selectedFields.length) throw new BusinessRuleError('Selecione ao menos uma coluna valida.');
    const items = await reportRepository.findForExport({
      tenantId: tenant.id, eventId: event.id, filters: normalizeFilters(payload),
      sortBy: payload.sortBy, sortOrder: payload.sortOrder
    });
    const lines = [selectedFields.map((field) => escapeCsv(field.label)).join(';')];
    items.forEach((item) => {
      const row = buildRow(item, selectedFields);
      lines.push(selectedFields.map((field) => escapeCsv(row[field.key])).join(';'));
    });
    return {
      filename: `relatorio-${event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'evento'}.csv`,
      content: `\uFEFF${lines.join('\r\n')}`,
      total: items.length,
      truncated: items.length >= 10000
    };
  }
}

module.exports = new ReportService();
