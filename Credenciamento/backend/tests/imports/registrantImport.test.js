const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const prisma = require('../../src/shared/database/prisma');
const importService = require('../../src/saas/services/registrantImportService');

async function workbookFile({ sheetName = 'ATIVOS', headers = null, rows = [] } = {}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers || importService.constants.COLUMNS.map((column) => column.header));
  rows.forEach((row) => sheet.addRow(row));
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return { originalname: 'credenciados.xlsx', size: buffer.length, buffer };
}

test('official Excel template contains ATIVOS and the exact required headers', async () => {
  const buffer = await importService.template();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.getWorksheet('ATIVOS');
  assert.ok(sheet);
  assert.deepEqual(
    importService.constants.COLUMNS.map((_, index) => sheet.getCell(1, index + 1).text),
    ['NOME E SOBRENOME', 'EMPRESA', 'RG', 'CPF', 'EMAIL', 'CELULAR']
  );
});

test('normalization and validation cover CPF, email, phone and empty name', () => {
  const row = importService.helpers.normalizeRow({ nome: '  Joao   da Silva ', empresa: ' ACME ', rg: ' MG 1 ', cpf: '529.982.247-25', email: ' JOAO@EXAMPLE.COM ', telefone: '(32) 99999-9999' });
  assert.deepEqual(row, { nome: 'Joao da Silva', empresa: 'ACME', rg: 'MG 1', cpf: '52998224725', email: 'joao@example.com', telefone: '32999999999' });
  assert.deepEqual(importService.helpers.validateRow(row), []);
  assert.ok(importService.helpers.validateRow({ ...row, nome: '', cpf: '11111111111', email: 'invalido', telefone: '1' }).length >= 4);
});

test('validated rows become real isolated registrants with check-in token and Excel source', async () => {
  const tenant = await prisma.tenant.findUnique({ where: { slug: 'empresa-homologacao' } });
  const user = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: 'admin@empresa-homologacao.com' } });
  const suffix = Date.now();
  const event = await prisma.event.create({ data: { tenantId: tenant.id, name: `Import Test ${suffix}`, status: 'active', isActive: true, autoApproveRegistrations: true } });
  const form = await prisma.form.create({ data: { tenantId: tenant.id, eventId: event.id, name: 'Formulario importacao', isActive: true, structureJson: { items: [
    { id: 'name-field', name: 'nome', label: 'Nome e sobrenome', type: 'text', required: true },
    { id: 'company-field', name: 'empresa', label: 'Empresa', type: 'text' },
    { id: 'rg-field', name: 'rg', label: 'RG', type: 'rg' },
    { id: 'cpf-field', name: 'cpf', label: 'CPF', type: 'cpf' },
    { id: 'email-field', name: 'email', label: 'E-mail', type: 'email' },
    { id: 'phone-field', name: 'telefone', label: 'Celular', type: 'phone' }
  ] } } });
  try {
    const foreignEvent = await prisma.event.findFirst({ where: { tenantId: { not: tenant.id }, deletedAt: null } });
    if (foreignEvent) {
      await assert.rejects(
        importService.validateFile({ tenantId: tenant.id, userId: user.id, eventPublicId: foreignEvent.publicId, file: await workbookFile() }),
        (error) => error.code === 'IMPORT_EVENT_NOT_FOUND'
      );
    }
    await assert.rejects(
      importService.validateFile({ tenantId: tenant.id, userId: user.id, eventPublicId: event.publicId, file: await workbookFile({ sheetName: 'OUTRA' }) }),
      (error) => error.code === 'IMPORT_SHEET_NOT_FOUND'
    );
    await assert.rejects(
      importService.validateFile({ tenantId: tenant.id, userId: user.id, eventPublicId: event.publicId, file: await workbookFile({ headers: ['NOME', 'EMPRESA', 'RG', 'CPF', 'EMAIL', 'CELULAR'] }) }),
      (error) => error.code === 'IMPORT_HEADERS_INVALID'
    );
    const file = await workbookFile({ rows: [
      ['Pessoa Importada', 'Empresa Excel', 'MG123', '529.982.247-25', `excel-${suffix}@example.com`, '(32) 99999-9999'],
      ['Pessoa Duplicada', 'Empresa Excel', 'MG124', '529.982.247-25', `duplicado-${suffix}@example.com`, '(32) 98888-8888'],
      ['', '', '', '', '', '']
    ] });
    const validated = await importService.validateFile({ tenantId: tenant.id, userId: user.id, eventPublicId: event.publicId, file });
    assert.equal(validated.totalRows, 2);
    assert.equal(validated.validRows, 1);
    assert.equal(validated.duplicateRows, 1);
    assert.equal(validated.status, 'ready');
    const completed = await importService.execute({ tenantId: tenant.id, userId: user.id, importJobId: validated.id, duplicatePolicy: 'ignore' });
    assert.equal(completed.status, 'completed');
    assert.equal(completed.importedRows, 1);
    assert.equal(completed.skippedRows, 1);
    const registrant = await prisma.registrant.findFirst({ where: { tenantId: tenant.id, eventId: event.id, email: `excel-${suffix}@example.com` } });
    assert.ok(registrant?.checkinToken);
    assert.equal(registrant.source, 'excel_import');
    assert.equal(registrant.cpf, '52998224725');
    assert.equal(registrant.phone, '32999999999');
    assert.equal(registrant.formId, form.id);
    assert.equal(Array.isArray(registrant.dataJson?.fields), true);
    assert.equal(registrant.dataJson.fields.length, 6);
    assert.equal(registrant.normalizedJson.source, 'excel_import');
    const leaked = await prisma.registrant.count({ where: { tenantId: { not: tenant.id }, eventId: event.id } });
    assert.equal(leaked, 0);
  } finally {
    await prisma.event.delete({ where: { id: event.id } });
  }
});
