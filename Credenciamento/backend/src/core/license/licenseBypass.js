// Fora da producao (AMBIENTE=homologacao ou local no backend/.env) a licenca nao e exigida:
// nem a do servidor nem a de cada empresa. Assim a empresa teste da homologacao funciona
// sem licenca. Para testar a licenca na homologacao, use LICENSE_ENFORCE=true.
// Sem a linha AMBIENTE (ou AMBIENTE=producao) a licenca continua obrigatoria.

const isTruthy = (value) => ['1', 'true', 'sim', 'yes'].includes(String(value || '').trim().toLowerCase());

const PRODUCTION_NAMES = new Set(['', 'producao', 'produção', 'production', 'prod']);

const isLicenseBypassed = (env = process.env) => {
  if (isTruthy(env.LICENSE_ENFORCE)) {
    return false;
  }

  const ambiente = String(env.AMBIENTE || '').trim().toLowerCase();
  return !PRODUCTION_NAMES.has(ambiente);
};

module.exports = { isLicenseBypassed };
