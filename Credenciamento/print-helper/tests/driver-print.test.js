const assert = require('node:assert/strict');
const test = require('node:test');
const { printJob, monochromeToBmp } = require('../server');

const officePrinter = { name: 'HP LaserJet Recepcao', sharePath: null, connectionType: 'windows', driverName: 'HP Universal Printing PCL 6', portName: 'IP_192.168.0.20' };

function fakeMonochrome(width = 20, height = 3) {
  const widthBytes = Math.ceil(width / 8);
  const data = Buffer.alloc(widthBytes * height, 0xff);
  data[0] = 0x00; // 8 pontos pretos na primeira linha
  return { width, height, widthBytes, data };
}

test('bitmap da etiqueta vira BMP monocromatico valido', () => {
  const bmp = monochromeToBmp(fakeMonochrome(), 300);
  assert.equal(bmp.toString('ascii', 0, 2), 'BM');
  assert.equal(bmp.readInt32LE(18), 20);
  assert.equal(bmp.readInt32LE(22), 3);
  assert.equal(bmp.readUInt16LE(28), 1);
  const rowStride = 4;
  const topRowOffset = 62 + (2 * rowStride); // BMP de baixo para cima: linha 0 fica por ultimo
  assert.equal(bmp[topRowOffset], 0x00);
  assert.equal(bmp[62], 0xff);
});

test('linguagem DRIVER desenha a etiqueta e manda pelo driver da impressora comum', async () => {
  let sentTo = null;
  const result = await printJob({
    id: 'drv-1',
    destination: { type: 'windows', printerName: 'HP LaserJet Recepcao' },
    language: 'DRIVER',
    contentBase64: Buffer.from('LMD-DRIVER-IMAGE\r\n').toString('base64'),
    renderSpec: { mode: 'FREE_BITMAP_V1', output: 'windows-driver', dpi: 300, widthMm: 100, heightMm: 40, elements: [] },
    profile: { language: 'DRIVER', dpi: 300, widthMm: 100, heightMm: 40, copies: 1 }
  }, {
    printers: [officePrinter],
    renderFreeLayoutBitmap: async () => ({ content: Buffer.from('TSPL'), monochrome: fakeMonochrome(), diagnostics: { mode: 'FREE_BITMAP_V1' } }),
    printWindowsDriverImage: async (name, bmp) => { sentTo = name; return { printerName: name, bytesSent: bmp.length, exitCode: 0, stderr: '', spoolAccepted: true }; },
    printWindowsRaw: async () => { throw new Error('nao deveria usar RAW'); }
  });
  assert.equal(sentTo, 'HP LaserJet Recepcao');
  assert.equal(result.code, 'DRIVER_PRINT_ACCEPTED');
  assert.equal(result.spoolAccepted, true);
});

test('linguagem DRIVER sem desenho da etiqueta explica o problema', async () => {
  await assert.rejects(printJob({
    id: 'drv-2',
    destination: { type: 'windows', printerName: 'HP LaserJet Recepcao' },
    language: 'DRIVER',
    contentBase64: Buffer.from('X').toString('base64'),
    profile: { language: 'DRIVER', widthMm: 100, heightMm: 40 }
  }, { printers: [officePrinter] }), { code: 'DRIVER_RENDER_SPEC_MISSING' });
});

test('guarda a ultima etiqueta desenhada e explica o papel do driver', async () => {
  const http = require('node:http');
  const { server } = require('../server');
  const result = await printJob({
    id: 'drv-3',
    destination: { type: 'windows', printerName: 'HP LaserJet Recepcao' },
    language: 'DRIVER',
    contentBase64: Buffer.from('X').toString('base64'),
    renderSpec: { mode: 'FREE_BITMAP_V1', output: 'windows-driver', dpi: 300, widthMm: 100, heightMm: 40, elements: [{ type: 'title' }] },
    profile: { language: 'DRIVER', widthMm: 100, heightMm: 40 }
  }, {
    printers: [officePrinter],
    renderFreeLayoutBitmap: async () => ({ content: Buffer.from('T'), monochrome: fakeMonochrome(), diagnostics: { mode: 'FREE_BITMAP_V1' } }),
    printWindowsDriverImage: async (name, bmp) => ({ printerName: name, bytesSent: bmp.length, exitCode: 0, stderr: '', spoolAccepted: true, placement: { pageWidthMm: 100, pageHeightMm: 12, scale: 1 } })
  });
  assert.match(result.message, /100 x 12 mm/);
  assert.match(result.message, /menor que a etiqueta/);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const body = await new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: '/last-label.bmp' }, (res) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve(Buffer.concat(chunks))); }));
  server.close();
  assert.equal(body.toString('ascii', 0, 2), 'BM');
});
