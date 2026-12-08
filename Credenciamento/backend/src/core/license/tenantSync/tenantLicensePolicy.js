// Regra de acesso por empresa, a partir do que o License Control sincronizou (Parte A).
// A decisao e sempre pelo campo "ativo" recebido (licenseActive).
//
// - Empresa vinculada ao License Control (licenseControlTenantId preenchido):
//   so acessa com licenseActive === true.
// - Empresa ainda sem vinculo (cadastrada antes da integracao): acessa normalmente,
//   a menos que LICENSE_REQUIRE_TENANT_SYNC=true, que passa a exigir o vinculo.

const { isLicenseBypassed } = require('../licenseBypass');

const isTruthyEnv = (value) => ['1', 'true', 'sim', 'yes'].includes(String(value || '').trim().toLowerCase());

const requiresTenantSync = (env = process.env) => isTruthyEnv(env.LICENSE_REQUIRE_TENANT_SYNC);

const getTenantLicenseBlock = (tenant, env = process.env) => {
  if (!tenant || isLicenseBypassed(env)) {
    return null;
  }

  const linked = Boolean(tenant.licenseControlTenantId);

  if (!linked) {
    return requiresTenantSync(env)
      ? {
        code: 'TENANT_LICENSE_MISSING',
        message: 'Esta empresa ainda não tem licença do Credenciamento. Fale com sua revenda.'
      }
      : null;
  }

  if (tenant.licenseActive === true) {
    return null;
  }

  const status = String(tenant.licenseStatus || '').toLowerCase();
  const reasons = {
    expired: 'A licença do Credenciamento desta empresa venceu.',
    revoked: 'A licença do Credenciamento desta empresa foi cancelada.',
    suspended: 'A licença do Credenciamento desta empresa está suspensa.'
  };

  return {
    code: 'TENANT_LICENSE_BLOCKED',
    message: `${reasons[status] || 'A licença do Credenciamento desta empresa não está ativa.'} Fale com sua revenda para regularizar.`
  };
};

module.exports = {
  getTenantLicenseBlock,
  requiresTenantSync
};
