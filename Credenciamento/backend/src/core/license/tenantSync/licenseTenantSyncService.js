// Parte A da integracao com o License Control: recebe cada empresa que ganha,
// renova ou perde a licenca e guarda os dados na tabela de empresas (tenants).
// A operacao e idempotente: o mesmo tenant_id pode chegar varias vezes.

const crypto = require('crypto');

const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');

const parseDate = (value) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return Boolean(value);
  const text = String(value ?? '').trim().toLowerCase();
  if (['true', '1', 'sim', 'yes'].includes(text)) return true;
  if (['false', '0', 'nao', 'não', 'no'].includes(text)) return false;
  return undefined;
};

const cleanText = (value) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
};

const slugify = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 48)
  .replace(/-+$/g, '');

// Confere o payload e devolve os dados normalizados ou a lista de erros.
const normalizeSyncPayload = (body) => {
  const errors = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['O corpo da requisicao precisa ser um objeto JSON.'] };
  }

  const tenantId = cleanText(body.tenant_id ?? body.company_id);
  const cnpj = onlyDigits(body.cnpj);
  const ativo = parseBoolean(body.ativo);
  const validade = parseDate(body.validade);
  const updatedAt = parseDate(body.updated_at);

  if (!tenantId) errors.push('tenant_id e obrigatorio.');
  if (cnpj && cnpj.length !== 14) errors.push('cnpj precisa ter 14 digitos.');
  if (ativo === undefined) errors.push('ativo precisa ser true ou false.');
  if (validade === undefined) errors.push('validade nao e uma data valida.');
  if (updatedAt === undefined) errors.push('updated_at nao e uma data valida.');

  if (!cleanText(body.empresa) && !cleanText(body.nome_fantasia)) {
    errors.push('Informe empresa ou nome_fantasia.');
  }

  if (errors.length) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      licenseControlTenantId: tenantId,
      cnpj: cnpj || null,
      legalName: cleanText(body.empresa),
      tradeName: cleanText(body.nome_fantasia),
      status: cleanText(body.status)?.toLowerCase() || null,
      ativo,
      validade,
      updatedAt,
      groupId: cleanText(body.group_id),
      groupName: cleanText(body.group_name)
    }
  };
};

const createLicenseTenantSyncService = ({ repository, now = () => new Date() }) => {
  const buildUniqueSlug = async (name, cnpj) => {
    const base = slugify(name) || (cnpj ? `empresa-${cnpj}` : 'empresa');
    let candidate = base;
    let attempt = 1;

    while (await repository.slugExists(candidate)) {
      attempt += 1;
      candidate = attempt <= 5 ? `${base}-${attempt}` : `${base}-${crypto.randomBytes(3).toString('hex')}`;
    }

    return candidate;
  };

  return {
    async sync(body) {
      const { errors, data } = normalizeSyncPayload(body);

      if (errors.length) {
        return { success: false, errors };
      }

      const licenseFields = {
        cnpj: data.cnpj,
        legalName: data.legalName,
        licenseControlTenantId: data.licenseControlTenantId,
        licenseStatus: data.status,
        licenseActive: data.ativo,
        licenseValidUntil: data.validade,
        licenseGroupId: data.groupId,
        licenseGroupName: data.groupName,
        licenseUpdatedAt: data.updatedAt,
        licenseSyncedAt: now()
      };

      // 1) mesma empresa do License Control; 2) empresa ja cadastrada aqui com o mesmo CNPJ
      // e ainda sem vinculo (cadastro antigo); 3) empresa nova.
      let tenant = await repository.findByLicenseControlId(data.licenseControlTenantId);

      if (!tenant && data.cnpj) {
        tenant = await repository.findUnlinkedByCnpj(data.cnpj);
      }

      if (tenant) {
        const storedUpdatedAt = tenant.licenseUpdatedAt ? new Date(tenant.licenseUpdatedAt) : null;

        if (
          tenant.licenseControlTenantId === data.licenseControlTenantId
          && storedUpdatedAt
          && data.updatedAt
          && data.updatedAt < storedUpdatedAt
        ) {
          return { success: true, action: 'ignored', reason: 'updated_at mais antigo que o ja salvo.' };
        }

        // O nome exibido no sistema (name) fica como esta: pode ter sido ajustado aqui.
        await repository.update(tenant.id, licenseFields);

        return { success: true, action: data.ativo ? 'updated' : 'disabled' };
      }

      const name = data.tradeName || data.legalName;
      await repository.create({
        ...licenseFields,
        name,
        slug: await buildUniqueSlug(name, data.cnpj),
        isActive: true
      });

      return { success: true, action: data.ativo ? 'created' : 'disabled' };
    }
  };
};

// Comparacao do token em tempo constante (nao revela o tamanho nem o conteudo).
const isValidSyncToken = (authorizationHeader, expectedToken) => {
  const expected = String(expectedToken || '');
  const header = String(authorizationHeader || '');

  if (!expected || !header.startsWith('Bearer ')) {
    return false;
  }

  const received = header.slice(7).trim();
  const a = crypto.createHash('sha256').update(received).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b) && received.length > 0;
};

module.exports = {
  createLicenseTenantSyncService,
  normalizeSyncPayload,
  isValidSyncToken,
  slugify
};
