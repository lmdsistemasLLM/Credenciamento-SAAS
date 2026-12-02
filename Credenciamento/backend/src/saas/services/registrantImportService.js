const ExcelJS = require('exceljs');
const prisma = require('../../shared/database/prisma');
const { BusinessRuleError, ConflictError, NotFoundError, ValidationError } = require('../../shared/errors');
const eventRepository = require('../repositories/eventRepository');
const formRepository = require('../repositories/formRepository');
const auditService = require('./auditService');
const { buildRegistrantStorage, normalizeDigits, normalizeFormItems, normalizeString } = require('../utils/registrantData');

const SHEET_NAME = 'ATIVOS';
const COLUMNS = [
  { header: 'NOME E SOBRENOME', key: 'nome', label: 'Nome e sobrenome', type: 'text' },
  { header: 'EMPRESA', key: 'empresa', label: 'Empresa', type: 'text' },
  { header: 'RG', key: 'rg', label: 'RG', type: 'rg' },
  { header: 'CPF', key: 'cpf', label: 'CPF', type: 'cpf' },
  { header: 'EMAIL', key: 'email', label: 'E-mail', type: 'email' },
  { header: 'CELULAR', key: 'telefone', label: 'Celular', type: 'phone' }
];
const MAX_FILE_SIZE = Number(process.env.REGISTRANT_IMPORT_MAX_FILE_BYTES || 10 * 1024 * 1024);
const MAX_ROWS = Number(process.env.REGISTRANT_IMPORT_MAX_ROWS || 10000);
const BATCH_SIZE = Number(process.env.REGISTRANT_IMPORT_BATCH_SIZE || 200);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanText(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function cellText(cell) {
  const value = cell?.value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if (Object.prototype.hasOwnProperty.call(value, 'formula')) return cleanText(value.result);
    if (Object.prototype.hasOwnProperty.call(value, 'text')) return cleanText(value.text);
    if (Array.isArray(value.richText)) return cleanText(value.richText.map((part) => part.text).join(''));
  }
  return cleanText(value);
}

function isValidCpf(value) {
  const cpf = normalizeDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calculate = (length) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) sum += Number(cpf[index]) * (length + 1 - index);
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return calculate(9) === Number(cpf[9]) && calculate(10) === Number(cpf[10]);
}

function normalizeRow(raw) {
  return {
    nome: cleanText(raw.nome),
    empresa: cleanText(raw.empresa),
    rg: cleanText(raw.rg),
    cpf: normalizeDigits(raw.cpf),
    email: cleanText(raw.email).toLowerCase(),
    telefone: normalizeDigits(raw.telefone)
  };
}

function validateRow(row) {
  const errors = [];
  if (!row.nome) errors.push({ field: 'nome', code: 'NAME_REQUIRED', message: 'Nome e obrigatorio.' });
  if (row.cpf && !isValidCpf(row.cpf)) errors.push({ field: 'cpf', code: 'CPF_INVALID', message: 'CPF deve ser valido e conter 11 digitos.' });
  if (row.email && !EMAIL_PATTERN.test(row.email)) errors.push({ field: 'email', code: 'EMAIL_INVALID', message: 'E-mail invalido.' });
  if (row.telefone && (row.telefone.length < 10 || row.telefone.length > 13)) errors.push({ field: 'telefone', code: 'PHONE_INVALID', message: 'Celular deve conter DDD e numero valido.' });
  return errors;
}

function normalizedFieldTokens(field) {
  return [field?.id, field?.name, field?.key, field?.label, field?.title, field?.type]
    .filter(Boolean)
    .map(normalizeString);
}

function resolveFormMapping(form) {
  const items = normalizeFormItems(form?.structureJson).filter((item) => item?.name);
  const aliases = {
    nome: ['nome', 'nome completo', 'nome e sobrenome', 'name', 'full name'],
    empresa: ['empresa', 'company', 'organizacao'],
    rg: ['rg', 'registro geral'],
    cpf: ['cpf', 'documento', 'document'],
    email: ['email', 'e-mail'],
    telefone: ['telefone', 'celular', 'phone', 'whatsapp']
  };
  const mapping = {};
  for (const column of COLUMNS) {
    const accepted = new Set(aliases[column.key].map(normalizeString));
    mapping[column.key] = items.find((item) => normalizedFieldTokens(item).some((token) => accepted.has(token))) || null;
  }
  const mappedIds = new Set(Object.values(mapping).filter(Boolean).map((field) => field.id || field.name));
  const missingRequired = items.filter((item) => (
    item.required === true
    && item.allowMissingOnImport !== true
    && !mappedIds.has(item.id || item.name)
    && !['section', 'title', 'subtitle', 'paragraph', 'divider'].includes(normalizeString(item.type))
  ));
  return { mapping, missingRequired };
}

function buildImportRawData(row, mapping) {
  return COLUMNS.reduce((data, column) => {
    const formField = mapping[column.key];
    const targetKey = formField?.name || column.key;
    data[targetKey] = row[column.key] || null;
    return data;
  }, {});
}

function jobDto(job, includeRows = true) {
  return {
    id: job.publicId,
    fileName: job.fileName,
    fileSize: job.fileSize,
    status: job.status,
    totalRows: job.totalRows,
    validRows: job.validRows,
    invalidRows: job.invalidRows,
    duplicateRows: job.duplicateRows,
    importedRows: job.importedRows,
    updatedRows: job.updatedRows,
    skippedRows: job.skippedRows,
    duplicatePolicy: job.duplicatePolicy,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    event: job.event ? { id: job.event.publicId, name: job.event.name } : null,
    user: job.user ? { id: job.user.publicId, name: job.user.name } : null,
    warnings: job.errorReportJson?.warnings || [],
    rows: includeRows && Array.isArray(job.rows)
      ? job.rows.map((row) => ({
          rowNumber: row.rowNumber,
          status: row.status,
          data: row.normalizedJson,
          errors: row.errorsJson || []
        }))
      : undefined
  };
}

async function ensureTenantEvent(eventPublicId, tenantId) {
  const event = await eventRepository.findByPublicIdAndTenantId(eventPublicId, tenantId);
  if (!event) throw new NotFoundError('Evento nao encontrado para esta empresa.', [], { code: 'IMPORT_EVENT_NOT_FOUND' });
  const form = await formRepository.findActiveByEventId(event.id);
  if (!form) throw new BusinessRuleError('O evento precisa possuir um formulario ativo antes da importacao.', [], { code: 'IMPORT_FORM_NOT_FOUND' });
  return { event, form };
}

async function template() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LMD Credenciamento';
  const sheet = workbook.addWorksheet(SHEET_NAME, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = COLUMNS.map((column) => ({ header: column.header, key: column.key, width: column.key === 'nome' ? 32 : 22 }));
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
  header.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.autoFilter = { from: 'A1', to: 'F1' };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function validateFile({ tenantId, userId, eventPublicId, file, requestContext }) {
  if (!file) throw new ValidationError('Selecione uma planilha XLSX.', [{ field: 'file', message: 'Arquivo obrigatorio.' }], { code: 'IMPORT_FILE_REQUIRED' });
  if (!String(file.originalname || '').toLowerCase().endsWith('.xlsx')) throw new ValidationError('Apenas arquivos .xlsx sao aceitos.', [], { code: 'IMPORT_FILE_TYPE_INVALID' });
  if (file.size > MAX_FILE_SIZE) throw new ValidationError(`O arquivo excede o limite de ${Math.floor(MAX_FILE_SIZE / 1024 / 1024)} MB.`, [], { code: 'IMPORT_FILE_TOO_LARGE' });
  if (!file.buffer || file.buffer[0] !== 0x50 || file.buffer[1] !== 0x4b) throw new ValidationError('O conteudo enviado nao e uma planilha XLSX valida.', [], { code: 'IMPORT_FILE_SIGNATURE_INVALID' });
  if (file.buffer.includes(Buffer.from('vbaProject.bin', 'ascii'))) throw new ValidationError('Planilhas com macros nao sao permitidas.', [], { code: 'IMPORT_MACRO_NOT_ALLOWED' });

  const { event, form } = await ensureTenantEvent(eventPublicId, tenantId);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file.buffer, { ignoreNodes: ['dataValidations'] });
  } catch (error) {
    throw new ValidationError('A planilha esta corrompida ou nao pode ser lida.', [], { code: 'IMPORT_FILE_CORRUPTED' });
  }
  const sheet = workbook.getWorksheet(SHEET_NAME);
  if (!sheet) throw new ValidationError(`A planilha deve possuir a aba ${SHEET_NAME}.`, [], { code: 'IMPORT_SHEET_NOT_FOUND' });
  if ((workbook.model?.media || []).length) throw new ValidationError('A planilha nao pode conter imagens.', [], { code: 'IMPORT_IMAGE_NOT_ALLOWED' });
  if ((sheet.model?.merges || []).length) throw new ValidationError('A planilha nao pode conter celulas mescladas.', [], { code: 'IMPORT_MERGED_CELLS_NOT_ALLOWED' });
  const headers = COLUMNS.map((_, index) => cellText(sheet.getCell(1, index + 1)));
  const expectedHeaders = COLUMNS.map((column) => column.header);
  if (headers.some((header, index) => header !== expectedHeaders[index])) {
    throw new ValidationError('Os cabecalhos da planilha foram alterados.', expectedHeaders.map((header, index) => ({ column: index + 1, expected: header, received: headers[index] || null })), { code: 'IMPORT_HEADERS_INVALID' });
  }

  const nonEmptyRows = [];
  let formulasFound = false;
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const worksheetRow = sheet.getRow(rowNumber);
    const values = COLUMNS.map((column, index) => {
      const cell = worksheetRow.getCell(index + 1);
      if (cell.value && typeof cell.value === 'object' && Object.prototype.hasOwnProperty.call(cell.value, 'formula')) formulasFound = true;
      return [column.key, cellText(cell)];
    });
    if (values.every(([, value]) => !value)) continue;
    nonEmptyRows.push({ rowNumber, raw: Object.fromEntries(values) });
  }
  if (formulasFound) throw new ValidationError('A planilha nao pode conter formulas.', [], { code: 'IMPORT_FORMULA_NOT_ALLOWED' });
  if (nonEmptyRows.length > MAX_ROWS) throw new ValidationError(`A planilha excede o limite de ${MAX_ROWS} linhas.`, [], { code: 'IMPORT_ROW_LIMIT_EXCEEDED' });

  const { mapping, missingRequired } = resolveFormMapping(form);
  const seen = new Map();
  const normalizedRows = nonEmptyRows.map(({ rowNumber, raw }) => {
    const data = normalizeRow(raw);
    const errors = validateRow(data);
    const duplicateKey = data.cpf ? `cpf:${data.cpf}` : data.email ? `email:${data.email}` : null;
    let status = errors.length ? 'invalid' : 'valid';
    if (!errors.length && duplicateKey && seen.has(duplicateKey)) {
      status = 'duplicate';
      errors.push({ field: duplicateKey.split(':')[0], code: 'DUPLICATE_IN_FILE', message: `Duplicado da linha ${seen.get(duplicateKey)}.` });
    } else if (duplicateKey) seen.set(duplicateKey, rowNumber);
    return { rowNumber, data, errors, status };
  });

  const candidateCpf = normalizedRows.filter((row) => row.status === 'valid' && row.data.cpf).map((row) => row.data.cpf);
  const candidateEmails = normalizedRows.filter((row) => row.status === 'valid' && row.data.email).map((row) => row.data.email);
  const existing = await prisma.registrant.findMany({
    where: { tenantId, eventId: event.id, deletedAt: null, OR: [candidateCpf.length ? { cpf: { in: candidateCpf } } : undefined, candidateEmails.length ? { email: { in: candidateEmails } } : undefined].filter(Boolean) },
    select: { id: true, cpf: true, email: true }
  });
  const byCpf = new Map(existing.filter((item) => item.cpf).map((item) => [item.cpf, item]));
  const byEmail = new Map(existing.filter((item) => item.email).map((item) => [item.email, item]));
  for (const row of normalizedRows) {
    if (row.status !== 'valid') continue;
    const match = (row.data.cpf && byCpf.get(row.data.cpf)) || (row.data.email && byEmail.get(row.data.email));
    if (match) {
      row.status = 'duplicate';
      row.duplicateOfId = match.id;
      row.errors.push({ field: row.data.cpf && byCpf.has(row.data.cpf) ? 'cpf' : 'email', code: 'DUPLICATE_IN_EVENT', message: 'Credenciado ja existe neste evento.' });
    }
  }

  const warnings = missingRequired.map((field) => ({
    code: 'REQUIRED_FORM_FIELD_MISSING',
    fieldId: field.id || null,
    fieldKey: field.name,
    label: field.label || field.title || field.name,
    message: `O campo obrigatorio ${field.label || field.name} nao existe no modelo Excel.`
  }));
  const counts = normalizedRows.reduce((result, row) => {
    result[row.status] = (result[row.status] || 0) + 1;
    return result;
  }, {});
  const job = await prisma.importJob.create({
    data: {
      tenantId,
      eventId: event.id,
      userId,
      fileName: cleanText(file.originalname).slice(0, 255),
      fileSize: file.size,
      totalRows: normalizedRows.length,
      validRows: counts.valid || 0,
      invalidRows: counts.invalid || 0,
      duplicateRows: counts.duplicate || 0,
      status: warnings.length ? 'validation_blocked' : 'ready',
      errorReportJson: { warnings },
      rows: { create: normalizedRows.map((row) => ({ rowNumber: row.rowNumber, status: row.status, normalizedJson: row.data, errorsJson: row.errors, duplicateOfId: row.duplicateOfId || null })) }
    },
    include: { event: true, user: true, rows: { orderBy: { rowNumber: 'asc' }, take: 100 } }
  });
  await auditService.log({ action: 'registrant_import.validate', entityName: 'ImportJob', entityPublicId: job.publicId, tenantId, userId, afterData: { eventId: event.publicId, totalRows: job.totalRows, status: job.status }, requestContext });
  return jobDto(job);
}

async function findTenantJob(importJobId, tenantId, includeRows = true) {
  const job = await prisma.importJob.findFirst({
    where: { publicId: importJobId, tenantId },
    include: { event: true, user: true, rows: includeRows ? { orderBy: { rowNumber: 'asc' }, take: 500 } : false }
  });
  if (!job) throw new NotFoundError('Importacao nao encontrada.', [], { code: 'IMPORT_JOB_NOT_FOUND' });
  return job;
}

async function execute({ tenantId, userId, importJobId, duplicatePolicy, requestContext }) {
  const job = await findTenantJob(importJobId, tenantId, false);
  if (job.status !== 'ready') throw new ConflictError('Esta importacao nao esta pronta ou ja foi processada.', [], { code: 'IMPORT_JOB_NOT_READY' });
  const { event, form } = await ensureTenantEvent(job.event.publicId, tenantId);
  const { mapping, missingRequired } = resolveFormMapping(form);
  if (missingRequired.length) throw new BusinessRuleError('O formulario possui campos obrigatorios ausentes no modelo Excel.', missingRequired.map((field) => ({ field: field.name, message: field.label || field.name })), { code: 'IMPORT_REQUIRED_FIELDS_MISSING' });
  await prisma.importJob.update({ where: { id: job.id }, data: { status: 'processing', startedAt: new Date(), duplicatePolicy } });
  const rows = await prisma.importJobRow.findMany({ where: { importJobId: job.id, status: { in: ['valid', 'duplicate'] } }, orderBy: { rowNumber: 'asc' } });
  let importedRows = 0;
  let updatedRows = 0;
  let skippedRows = 0;
  let failedRows = 0;
  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    const batch = rows.slice(offset, offset + BATCH_SIZE);
    await prisma.$transaction(async (tx) => {
      for (const row of batch) {
        try {
          if (row.status === 'duplicate' && (!row.duplicateOfId || duplicatePolicy === 'ignore')) {
            skippedRows += 1;
            await tx.importJobRow.update({ where: { id: row.id }, data: { status: 'skipped' } });
            continue;
          }
          const snapshot = buildRegistrantStorage({ rawData: buildImportRawData(row.normalizedJson, mapping), form });
          snapshot.dataJson.source = 'excel_import';
          snapshot.normalizedJson.source = 'excel_import';
          const data = {
            dataJson: snapshot.dataJson, normalizedJson: snapshot.normalizedJson,
            document: snapshot.document, documentType: snapshot.documentType, cpf: snapshot.cpf,
            cnpj: snapshot.cnpj, phone: snapshot.phone, email: snapshot.email,
            name: snapshot.participantName, company: snapshot.company, city: snapshot.city,
            state: snapshot.state, source: 'excel_import',
            status: event.autoApproveRegistrations ? 'approved' : 'pending', updatedById: userId
          };
          let registrant;
          if (row.duplicateOfId && duplicatePolicy === 'update') {
            registrant = await tx.registrant.update({ where: { id: row.duplicateOfId }, data });
            updatedRows += 1;
          } else {
            registrant = await tx.registrant.create({ data: { ...data, tenantId, eventId: event.id, formId: form.id, createdById: userId } });
            importedRows += 1;
          }
          await tx.importJobRow.update({ where: { id: row.id }, data: { status: row.duplicateOfId ? 'updated' : 'imported', registrantId: registrant.id, errorsJson: [] } });
        } catch (error) {
          failedRows += 1;
          await tx.importJobRow.update({ where: { id: row.id }, data: { status: 'failed', errorsJson: [{ code: 'ROW_PROCESSING_FAILED', message: 'Nao foi possivel importar esta linha.' }] } });
        }
      }
    });
  }
  const completedStatus = failedRows ? 'completed_with_errors' : 'completed';
  const completed = await prisma.importJob.update({
    where: { id: job.id },
    data: { status: completedStatus, importedRows, updatedRows, skippedRows, invalidRows: job.invalidRows + failedRows, completedAt: new Date() },
    include: { event: true, user: true, rows: { orderBy: { rowNumber: 'asc' }, take: 100 } }
  });
  await auditService.log({ action: 'registrant_import.execute', entityName: 'ImportJob', entityPublicId: job.publicId, tenantId, userId, afterData: { importedRows, updatedRows, skippedRows, failedRows, duplicatePolicy }, requestContext });
  return jobDto(completed);
}

async function get({ tenantId, importJobId }) {
  return jobDto(await findTenantJob(importJobId, tenantId));
}

async function list({ tenantId, limit }) {
  const jobs = await prisma.importJob.findMany({ where: { tenantId }, include: { event: true, user: true }, orderBy: { createdAt: 'desc' }, take: limit });
  return jobs.map((job) => jobDto(job, false));
}

async function errorsCsv({ tenantId, importJobId }) {
  const job = await findTenantJob(importJobId, tenantId, false);
  const rows = await prisma.importJobRow.findMany({ where: { importJobId: job.id }, orderBy: { rowNumber: 'asc' } });
  const lines = ['Linha;Status;Nome;CPF;Email;Celular;Erros'];
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  for (const row of rows.filter((item) => ['invalid', 'duplicate', 'failed', 'skipped'].includes(item.status))) {
    lines.push([row.rowNumber, row.status, row.normalizedJson?.nome, row.normalizedJson?.cpf, row.normalizedJson?.email, row.normalizedJson?.telefone, (row.errorsJson || []).map((error) => error.message).join(' | ')].map(escape).join(';'));
  }
  return Buffer.from(`\ufeff${lines.join('\r\n')}\r\n`, 'utf8');
}

module.exports = { template, validateFile, execute, get, list, errorsCsv, constants: { SHEET_NAME, COLUMNS, MAX_FILE_SIZE, MAX_ROWS, BATCH_SIZE }, helpers: { isValidCpf, normalizeRow, validateRow, resolveFormMapping } };
