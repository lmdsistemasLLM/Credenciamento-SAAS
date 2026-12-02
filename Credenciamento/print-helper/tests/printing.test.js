const assert = require('node:assert/strict');
const test = require('node:test');
const {
  server,
  resolvePrintJob,
  normalizePrintJob,
  decodeBase64Strict,
  resolveWindowsPrinter,
  testPrinter,
  printJob
} = require('../server');

const raw = Buffer.from('^XA^FO20,20^FDLMD TEST^FS^XZ');
const contentBase64 = raw.toString('base64');
const printer = {
  name: 'LABEL (1)',
  sharePath: null,
  connectionType: 'windows',
  computerName: null,
  driverName: 'LABEL',
  portName: 'USB001'
};
const sharedPrinter = {
  ...printer,
  name: 'Fila LABEL',
  sharePath: '\\\\PC\\LABEL',
  connectionType: 'windows-share',
  computerName: null
};
const baseJob = {
  id: 'job-1',
  destination: { type: 'windows', printerName: 'LABEL (1)', transportMode: 'raw' },
  language: 'ZPL',
  dataType: 'RAW',
  contentBase64,
  profile: { language: 'ZPL', dpi: 203, widthMm: 100, heightMm: 40, copies: 1 }
};
const accepted = (name, bytes) => ({
  printerName: name,
  bytesSent: bytes.length,
  exitCode: 0,
  stderr: '',
  spoolAccepted: true
});
const printDependencies = {
  printers: [printer, sharedPrinter],
  printWindowsRaw: async (name, bytes) => accepted(name, bytes)
};

for (const [name, wrap] of [
  ['payload na raiz', (job) => job],
  ['payload em printJob', (job) => ({ printJob: job })],
  ['payload em job', (job) => ({ job })],
  ['payload em data.printJob', (job) => ({ data: { printJob: job } })],
  ['payload em printerConfig', (job) => ({ printerConfig: job })]
]) {
  test(name, async () => {
    const body = wrap(baseJob);
    assert.equal(resolvePrintJob(body), baseJob);
    const result = await printJob(body, printDependencies);
    assert.equal(result.success, true);
    assert.equal(result.spoolAccepted, true);
    assert.equal(result.bytesSent, raw.length);
  });
}

test('normaliza aliases do trabalho', () => {
  const normalized = normalizePrintJob({
    jobId: 'alias-1',
    printerDestination: { type: 'windows', printerName: ' LABEL (1) ' },
    printerLanguage: 'zpl',
    payloadBase64: contentBase64
  });
  assert.equal(normalized.id, 'alias-1');
  assert.equal(normalized.destination.printerName, 'LABEL (1)');
  assert.equal(normalized.language, 'ZPL');
  assert.equal(normalized.contentBase64, contentBase64);
});

test('base64 valido', () => {
  assert.deepEqual(decodeBase64Strict(contentBase64), raw);
});

test('base64 vazio', () => {
  assert.throws(() => decodeBase64Strict(''), { code: 'PRINT_JOB_EMPTY' });
});

test('base64 invalido', () => {
  assert.throws(() => decodeBase64Strict('***'), { code: 'PRINT_JOB_INVALID_BASE64' });
});

test('fila com parenteses e correspondencia exata', async () => {
  const result = await resolveWindowsPrinter('LABEL (1)', [printer]);
  assert.equal(result.matchedPrinter, printer);
  assert.equal(result.matchType, 'exact');
});

test('fila com espacos externos', async () => {
  const result = await resolveWindowsPrinter('  LABEL (1)  ', [printer]);
  assert.equal(result.matchedPrinter, printer);
});

test('fallback case-insensitive', async () => {
  const result = await resolveWindowsPrinter('label (1)', [printer]);
  assert.equal(result.matchedPrinter, printer);
  assert.equal(result.matchType, 'case-insensitive');
});

test('fila inexistente nao aproxima LABEL de LABEL (1)', async () => {
  const result = await resolveWindowsPrinter('LABEL', [printer]);
  assert.equal(result.matchedPrinter, null);
  assert.deepEqual(result.availablePrinterNames, ['LABEL (1)']);
});

test('caminho UNC', async () => {
  const result = await resolveWindowsPrinter('\\\\PC\\LABEL', [sharedPrinter]);
  assert.equal(result.matchedPrinter, sharedPrinter);
});

test('/printer/test aceita configuracao direta', async () => {
  const result = await testPrinter({
    destination: { type: 'windows', printerName: 'LABEL (1)' },
    language: 'ZPL'
  }, { printers: [printer] });
  assert.equal(result.code, 'WINDOWS_PRINTER_READY');
  assert.equal(result.driverName, 'LABEL');
  assert.equal(result.portName, 'USB001');
});

test('/printer/test retorna diagnostico da fila inexistente', async () => {
  const result = await testPrinter({
    destination: { type: 'windows', printerName: 'LABEL' },
    language: 'ZPL'
  }, { printers: [printer] });
  assert.equal(result.code, 'WINDOWS_PRINTER_NOT_FOUND');
  assert.deepEqual(result.availablePrinterNames, ['LABEL (1)']);
  assert.equal(result.matchFound, false);
});

test('destino IP envia todos os bytes', async () => {
  let sent = null;
  const result = await printJob({
    ...baseJob,
    destination: { type: 'network', host: '127.0.0.1', port: 9100 }
  }, {
    socketOperation: async (host, port, bytes) => { sent = { host, port, bytes }; }
  });
  assert.equal(sent.host, '127.0.0.1');
  assert.equal(sent.bytes.length, raw.length);
  assert.equal(result.spoolAccepted, true);
});

test('processo RAW com erro propaga falha', async () => {
  await assert.rejects(
    printJob(baseJob, {
      printers: [printer],
      printWindowsRaw: async () => { throw Object.assign(new Error('driver error'), { code: 'RAW_PRINT_FAILED' }); }
    }),
    { code: 'RAW_PRINT_FAILED' }
  );
});

test('processo RAW com timeout propaga diagnostico', async () => {
  await assert.rejects(
    printJob(baseJob, {
      printers: [printer],
      printWindowsRaw: async () => {
        throw Object.assign(new Error('O envio para a impressora excedeu o tempo limite.'), {
          code: 'RAW_PRINT_TIMEOUT',
          details: { spoolAccepted: false, bytesSent: 0 }
        });
      }
    }),
    { code: 'RAW_PRINT_TIMEOUT' }
  );
});

test('nunca aceita sucesso sem spoolAccepted true', async () => {
  await assert.rejects(
    printJob(baseJob, {
      printers: [printer],
      printWindowsRaw: async () => ({
        printerName: printer.name,
        bytesSent: raw.length,
        exitCode: 0,
        stderr: '',
        spoolAccepted: false
      })
    }),
    { code: 'RAW_PRINT_NOT_ACCEPTED' }
  );
});

test('resposta HTTP de erro sempre finaliza com JSON', async (context) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/print`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ printJob: { ...baseJob, contentBase64: '' } })
  });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.equal(body.code, 'PRINT_JOB_EMPTY');
  assert.equal(body.success, false);
});
