const assert = require('node:assert/strict');
const test = require('node:test');
const http = require('node:http');
const { server, buildStatusPage, buildTrayScript } = require('../server');

function request(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.on('error', reject);
  });
}

test('pagina de status traz versao, impressoras e confirmacao de instalacao', () => {
  const html = buildStatusPage();
  assert.match(html, /<title>LMD Robô de Impressão<\/title>/);
  assert.match(html, /Impressoras deste computador/);
  assert.match(html, /Instalação concluída/);
  assert.match(html, /fetch\('\/printers'\)/);
});

test('navegador recebe HTML na raiz e clientes da API continuam recebendo JSON', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();

  const page = await request(port, '/', { accept: 'text/html,application/xhtml+xml' });
  assert.equal(page.status, 200);
  assert.match(page.type, /text\/html/);

  const status = await request(port, '/status?instalado=1');
  assert.match(status.type, /text\/html/);

  const api = await request(port, '/', { accept: 'application/json' });
  assert.match(api.type, /application\/json/);
  assert.equal(JSON.parse(api.body).status, 'online');

  const health = await request(port, '/health', { accept: 'text/html' });
  assert.match(health.type, /application\/json/);
});

test('pagina do proprio Helper pode chamar a API', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const res = await request(port, '/health', { origin: 'http://127.0.0.1:3210' });
  assert.equal(res.status, 200);
});

test('script da bandeja encerra junto com o Helper', () => {
  const script = buildTrayScript();
  assert.match(script, /NotifyIcon/);
  assert.match(script, new RegExp(`\\$helperPid = ${process.pid}`));
  assert.match(script, /Get-Process -Id \$helperPid/);
});

test('status conta as impressoras com falha para a pagina e a bandeja', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  await new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/print', method: 'POST', headers: { 'content-type': 'application/json' } }, (res) => { res.resume(); res.on('end', resolve); });
    req.end(JSON.stringify({ printJob: { id: 'falha-1', destination: { type: 'windows', printerName: 'NAO EXISTE' }, language: 'TSPL', contentBase64: 'U0laRQ==' } }));
  });
  const health = JSON.parse((await request(port, '/health')).body);
  assert.ok(health.activity.failed >= 1);
  assert.equal(health.activity.last.success, false);
  assert.equal(health.activity.last.printer, 'NAO EXISTE');
});
