const test = require('node:test');
const assert = require('node:assert/strict');

const documento = require('../../src/shared/documents/documento');
const { licenseConfigBodySchema } = require('../../src/core/license/types/licenseSchemas');
const httpLicenseProvider = require('../../src/core/license/providers/httpLicenseProvider');
const { buildRegistrantStorage, normalizeDocumentKey } = require('../../src/saas/utils/registrantData');

test('CPF valido e invalido', () => {
  assert.equal(documento.documentoValido('529.982.247-25'), true);
  assert.equal(documento.documentoValido('52998224725'), true);
  assert.equal(documento.documentoValido('529.982.247-24'), false);
  assert.equal(documento.documentoValido('111.111.111-11'), false);
  assert.equal(documento.tipoDocumento('529.982.247-25'), 'cpf');
});

test('CNPJ numerico continua valido', () => {
  assert.equal(documento.documentoValido('11.222.333/0001-81'), true);
  assert.equal(documento.documentoValido('47.645.430/0001-24'), true);
  assert.equal(documento.documentoValido('11.222.333/0001-82'), false);
  assert.equal(documento.documentoValido('00.000.000/0000-00'), false);
  assert.equal(documento.tipoDocumento('11222333000181'), 'cnpj');
});

test('CNPJ alfanumerico valido e invalido', () => {
  assert.equal(documento.documentoValido('12.ABC.345/01DE-35'), true);
  assert.equal(documento.documentoValido('12.ABC.345/01DE-36'), false);
  assert.equal(documento.documentoValido('12ABC34501DEAB'), false);
  assert.equal(documento.tipoDocumento('12ABC34501DE35'), 'cnpj');
});

test('documento com pontuacao e minusculas e normalizado', () => {
  assert.equal(documento.normalizarDocumento('12.abc.345/01de-35'), '12ABC34501DE35');
  assert.equal(documento.normalizarDocumento(' 529.982.247-25 '), '52998224725');
  assert.equal(documento.documentoValido('12.abc.345/01de-35'), true);
});

test('formatacao e mascara de digitacao', () => {
  assert.equal(documento.formatarDocumento('52998224725'), '529.982.247-25');
  assert.equal(documento.formatarDocumento('11222333000181'), '11.222.333/0001-81');
  assert.equal(documento.formatarDocumento('12abc34501de35'), '12.ABC.345/01DE-35');
  assert.equal(documento.formatarDocumento('123'), '123');
  assert.equal(documento.mascararDocumentoDigitado('5299822'), '529.982.2');
  assert.equal(documento.mascararDocumentoDigitado('52998224725'), '529.982.247-25');
  assert.equal(documento.mascararDocumentoDigitado('112223330001'), '11.222.333/0001');
  assert.equal(documento.mascararDocumentoDigitado('12a'), '12.A');
  assert.equal(documento.mascararDocumentoDigitado('12abc34501de3599').length, 18);
  assert.equal(documento.rotuloDocumento('52998224725'), 'CPF');
  assert.equal(documento.rotuloDocumento('12ABC34501DE35'), 'CNPJ');
  assert.equal(documento.rotuloDocumento(''), 'CPF/CNPJ');
});

test('chave de participante: so digitos, exceto CNPJ alfanumerico', () => {
  assert.equal(normalizeDocumentKey('529.982.247-25'), '52998224725');
  assert.equal(normalizeDocumentKey('11.222.333/0001-81'), '11222333000181');
  assert.equal(normalizeDocumentKey('12.abc.345/01de-35'), '12ABC34501DE35');
  assert.equal(normalizeDocumentKey('(32) 99999-9999'), '32999999999');
  assert.equal(normalizeDocumentKey('MG-12.345'), '12345');
});

test('configuracao da licenca aceita CPF, CNPJ e CNPJ alfanumerico', () => {
  assert.equal(licenseConfigBodySchema.parse({ licenseCnpj: '529.982.247-25' }).licenseCnpj, '52998224725');
  assert.equal(licenseConfigBodySchema.parse({ licenseCnpj: '47.645.430/0001-24' }).licenseCnpj, '47645430000124');
  assert.equal(licenseConfigBodySchema.parse({ licenseCnpj: '12.abc.345/01de-35' }).licenseCnpj, '12ABC34501DE35');
  assert.throws(() => licenseConfigBodySchema.parse({ licenseCnpj: '12.ABC.345/01DE-36' }));
  assert.throws(() => licenseConfigBodySchema.parse({ licenseCnpj: '11111111111' }));
  // Outros campos continuam podendo ser alterados sem tocar no documento.
  assert.deepEqual(licenseConfigBodySchema.parse({ environment: 'production' }), { environment: 'production' });
});

test('chamada ao License Control mantem o campo cnpj, sem pontuacao e em maiusculas', () => {
  const base = { licenseKey: 'k', licenseProjectSlug: 'p', environment: 'production' };
  // Cliente antigo: CNPJ gravado com pontuacao continua sendo enviado.
  assert.equal(httpLicenseProvider.buildPayload({ ...base, licenseCnpj: '47.645.430/0001-24' }).cnpj, '47645430000124');
  assert.equal(httpLicenseProvider.buildPayload({ ...base, licenseCnpj: '52998224725' }).cnpj, '52998224725');
  assert.equal(httpLicenseProvider.buildPayload({ ...base, licenseCnpj: '12.abc.345/01de-35' }).cnpj, '12ABC34501DE35');
  assert.equal('cpf' in httpLicenseProvider.buildPayload({ ...base, licenseCnpj: '52998224725' }), false);
});

const form = {
  structureJson: [
    { id: 'f-nome', name: 'nome', label: 'Nome completo', type: 'text' },
    { id: 'f-cnpj', name: 'cnpj', label: 'CNPJ', type: 'cnpj', numericOnly: true },
    { id: 'f-cpf', name: 'cpf', label: 'CPF', type: 'cpf', numericOnly: true }
  ]
};

test('inscricao com CNPJ alfanumerico guarda as letras', () => {
  const storage = buildRegistrantStorage({ rawData: { nome: 'Empresa Nova', cnpj: '12.abc.345/01de-35' }, form });
  assert.equal(storage.cnpj, '12ABC34501DE35');
  assert.equal(storage.document, '12ABC34501DE35');
  assert.equal(storage.documentType, 'CNPJ');
});

test('inscricao antiga com CNPJ numerico continua igual', () => {
  const storage = buildRegistrantStorage({ rawData: { nome: 'Cliente Antigo', cnpj: '11.222.333/0001-81' }, form });
  assert.equal(storage.cnpj, '11222333000181');
  assert.equal(storage.document, '11222333000181');
  assert.equal(storage.documentType, 'CNPJ');
});

test('inscricao com CPF continua igual', () => {
  const storage = buildRegistrantStorage({ rawData: { nome: 'Maria da Silva', cpf: '529.982.247-25' }, form });
  assert.equal(storage.cpf, '52998224725');
  assert.equal(storage.document, '52998224725');
  assert.equal(storage.documentType, 'CPF');
});
