const jwt = require('jsonwebtoken');

// Validacao local (offline) do token da licenca com a chave PUBLICA RS256 do License Control.
// Algoritmo fixo RS256: nunca aceita HS256 nem "none".

const onlyDigits = (value) => String(value || '').replace(/\D/g, '');

const readClaim = (payload, ...names) => {
  for (const name of names) {
    if (payload?.[name] !== undefined && payload?.[name] !== null) return payload[name];
  }
  return undefined;
};

const decodeTokenHeader = (token) => {
  try {
    return jwt.decode(token, { complete: true })?.header || null;
  } catch (error) {
    return null;
  }
};

const verifyLicenseTokenLocally = ({ token, publicKey, projectSlug, cnpj, effectiveBlockAt, now = new Date() }) => {
  if (!token) {
    return { valid: false, reason: 'LICENSE_TOKEN_MISSING', message: 'Nenhum token de licenca salvo.' };
  }

  if (!publicKey) {
    return { valid: false, reason: 'LICENSE_PUBLIC_KEY_MISSING', message: 'Chave publica da licenca nao configurada.' };
  }

  let payload;

  try {
    payload = jwt.verify(token, publicKey, { algorithms: ['RS256'], clockTimestamp: Math.floor(now.getTime() / 1000) });
  } catch (error) {
    const expired = error?.name === 'TokenExpiredError';
    return {
      valid: false,
      reason: expired ? 'LICENSE_TOKEN_EXPIRED' : 'LICENSE_TOKEN_INVALID',
      message: expired ? 'O token da licenca venceu.' : 'A assinatura do token da licenca nao confere.'
    };
  }

  const tokenSlug = readClaim(payload, 'projectSlug', 'project_slug', 'project');
  if (projectSlug && tokenSlug !== undefined && String(tokenSlug) !== String(projectSlug)) {
    return { valid: false, reason: 'LICENSE_PROJECT_MISMATCH', message: 'O token pertence a outro projeto.' };
  }

  const tokenCnpj = readClaim(payload, 'cnpj');
  if (cnpj && tokenCnpj !== undefined && onlyDigits(tokenCnpj) !== onlyDigits(cnpj)) {
    return { valid: false, reason: 'LICENSE_CNPJ_MISMATCH', message: 'O token pertence a outro CNPJ.' };
  }

  const blockAt = readClaim(payload, 'effectiveBlockAt', 'effective_block_at') || effectiveBlockAt;
  if (blockAt) {
    const blockDate = new Date(typeof blockAt === 'number' && blockAt < 1e12 ? blockAt * 1000 : blockAt);
    if (!Number.isNaN(blockDate.getTime()) && now >= blockDate) {
      return { valid: false, reason: 'LICENSE_GRACE_ENDED', message: 'A licenca passou do prazo de carencia.' };
    }
  }

  return { valid: true, payload };
};

module.exports = {
  decodeTokenHeader,
  verifyLicenseTokenLocally
};
