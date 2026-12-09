// Documento do cliente/participante: CPF (11 digitos), CNPJ numerico (14 digitos)
// ou CNPJ alfanumerico (Receita Federal, julho/2026: 12 primeiros caracteres
// podem ter letras A-Z, os 2 ultimos sao digitos verificadores).
// Mesma regra do License Control. A copia ESM para as telas fica em
// Credenciamento/shared/documento/documento.js e deve ter a mesma logica.

const CNPJ_PATTERN = /^[0-9A-Z]{12}[0-9]{2}$/;
const CPF_PATTERN = /^[0-9]{11}$/;

// Remove tudo que nao for letra ou numero e converte para maiusculas.
function normalizarDocumento(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase();
}

function todosIguais(valor) {
  return /^(.)\1+$/.test(valor);
}

function cpfValido(valor) {
  const cpf = normalizarDocumento(valor);
  if (!CPF_PATTERN.test(cpf) || todosIguais(cpf)) return false;

  const calcular = (tamanho) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i += 1) soma += Number(cpf[i]) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  return calcular(9) === Number(cpf[9]) && calcular(10) === Number(cpf[10]);
}

// Calculo oficial (vale para o numerico e o alfanumerico): cada caractere vale
// codigoASCII - 48; pesos de 2 a 9 da direita para a esquerda, recomecando em 2.
function digitoCnpj(base) {
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i -= 1) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

function cnpjValido(valor) {
  const cnpj = normalizarDocumento(valor);
  if (!CNPJ_PATTERN.test(cnpj) || todosIguais(cnpj)) return false;

  const primeiro = digitoCnpj(cnpj.slice(0, 12));
  const segundo = digitoCnpj(cnpj.slice(0, 13));
  return primeiro === Number(cnpj[12]) && segundo === Number(cnpj[13]);
}

// 'cpf' | 'cnpj' | null, apenas pelo formato (sem conferir os digitos).
function tipoDocumento(valor) {
  const documento = normalizarDocumento(valor);
  if (CPF_PATTERN.test(documento)) return 'cpf';
  if (CNPJ_PATTERN.test(documento)) return 'cnpj';
  return null;
}

function documentoValido(valor) {
  const tipo = tipoDocumento(valor);
  if (tipo === 'cpf') return cpfValido(valor);
  if (tipo === 'cnpj') return cnpjValido(valor);
  return false;
}

// Formata com a mascara certa: CPF 000.000.000-00, CNPJ XX.XXX.XXX/XXXX-00.
// Valores fora do padrao voltam como vieram (sem quebrar dados antigos).
function formatarDocumento(valor) {
  const documento = normalizarDocumento(valor);
  const tipo = tipoDocumento(documento);
  if (tipo === 'cpf') {
    return documento.replace(/^(.{3})(.{3})(.{3})(.{2})$/, '$1.$2.$3-$4');
  }
  if (tipo === 'cnpj') {
    return documento.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
  }
  return String(valor ?? '');
}

// Mascara progressiva para campos de digitacao: ate 11 numeros usa CPF;
// acima disso, ou com letra, usa CNPJ. Limite de 18 caracteres.
function mascararDocumentoDigitado(valor) {
  const documento = normalizarDocumento(valor).slice(0, 14);
  const temLetra = /[A-Z]/.test(documento);

  if (!temLetra && documento.length <= 11) {
    return documento
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
  }

  const partes = [
    documento.slice(0, 2),
    documento.slice(2, 5),
    documento.slice(5, 8),
    documento.slice(8, 12),
    documento.slice(12, 14)
  ];
  let saida = partes[0];
  if (partes[1]) saida += `.${partes[1]}`;
  if (partes[2]) saida += `.${partes[2]}`;
  if (partes[3]) saida += `/${partes[3]}`;
  if (partes[4]) saida += `-${partes[4]}`;
  return saida;
}

// Rotulo do documento conforme o tamanho: "CPF", "CNPJ" ou "CPF/CNPJ".
function rotuloDocumento(valor) {
  const tipo = tipoDocumento(valor);
  if (tipo === 'cpf') return 'CPF';
  if (tipo === 'cnpj') return 'CNPJ';
  return 'CPF/CNPJ';
}

// Chave de comparacao/armazenamento retrocompativel para documentos de
// participantes: preserva o CNPJ alfanumerico (com letras) e, para todo o resto,
// continua usando somente os digitos, como o sistema sempre gravou.
function chaveDocumento(valor) {
  const documento = normalizarDocumento(valor);
  if (CNPJ_PATTERN.test(documento) && /[A-Z]/.test(documento)) return documento;
  return String(valor ?? '').replace(/\D/g, '');
}

module.exports = {
  normalizarDocumento,
  documentoValido,
  cpfValido,
  cnpjValido,
  tipoDocumento,
  formatarDocumento,
  mascararDocumentoDigitado,
  rotuloDocumento,
  chaveDocumento
};
