// Resumo da licença da instalacao que pode ir para o navegador (sem chave, token nem CNPJ).

const MESSAGES = {
  LICENSE_CONFIG_MISSING: 'A licença do sistema ainda não foi configurada.',
  LICENSE_GRACE_ENDED: 'A licença do sistema venceu e o prazo de carência acabou.',
  LICENSE_OFFLINE_WINDOW_EXPIRED: 'O sistema está há mais de 72 horas sem confirmar a licença. Verifique a internet do servidor.',
  LICENSE_CLOCK_TAMPERED: 'O relógio do servidor foi alterado. A licença precisa ser confirmada online.',
  LICENSE_STARTUP_VALIDATION_FAILED: 'Não foi possível confirmar a licença ao iniciar o sistema.',
  LICENSE_TOKEN_INVALID: 'O token da licença não confere. A licença precisa ser confirmada online.',
  LICENSE_TOKEN_EXPIRED: 'O token da licença venceu. A licença precisa ser confirmada online.',
  LICENSE_EXPIRED: 'A licença do sistema está vencida.',
  LICENSE_REVOKED: 'A licença do sistema foi cancelada.',
  LICENSE_SUSPENDED: 'A licença do sistema está suspensa.'
};

const toIso = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const toPublicLicenseStatus = (status) => {
  if (!status) {
    return null;
  }

  const reason = status.blockReason || null;
  const blocked = !status.isAllowed;
  const grace = status.isAllowed && status.status === 'grace';
  let message = null;

  if (blocked) {
    message = status.lastError && !/fetch failed|ECONN|timeout|abort/i.test(status.lastError)
      ? status.lastError
      : MESSAGES[reason] || 'A licença do sistema não permite o acesso no momento.';
  } else if (grace) {
    const until = toIso(status.data?.effectiveBlockAt);
    message = until
      ? `Licença vencida. Regularize até ${new Date(until).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} para não ter o acesso bloqueado.`
      : 'Licença vencida. Regularize para não ter o acesso bloqueado.';
  }

  return {
    status: blocked ? 'blocked' : (status.status || 'unknown'),
    allowed: Boolean(status.isAllowed),
    grace,
    reason: blocked ? (reason || 'LICENSE_BLOCKED') : null,
    message,
    offlineMode: Boolean(status.offlineMode),
    expiresAt: toIso(status.data?.expiresAt),
    effectiveBlockAt: toIso(status.data?.effectiveBlockAt),
    lastOnlineValidation: toIso(status.data?.lastOnlineValidation),
    checkedAt: toIso(status.checkedAt)
  };
};

module.exports = { toPublicLicenseStatus };
