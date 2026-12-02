const { sendSuccess } = require('../../shared/http/apiResponse');
const tenantService = require('../services/tenantService');

exports.getCurrentTenant = async (req, res) => {
  const tenant = await tenantService.getCurrentTenant({
    tenant: req.tenant
  });

  return sendSuccess(res, {
    data: tenant,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.updateSettings = async (req, res) => {
  const result = await tenantService.updateSettings({
    tenant: req.tenant,
    payload: req.validatedBody,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: result,
    message: result.message,
    meta: {
      requestId: req.context.requestId
    }
  });
};

async function sendSettingsUpdate(req, res, result) {
  return sendSuccess(res, {
    data: result,
    message: result.message,
    meta: { requestId: req.context.requestId }
  });
}

exports.updateAdminBranding = async (req, res) => {
  const result = await tenantService.updateAdminBranding({
    tenant: req.tenant,
    logoUrl: req.validatedBody.logoUrl,
    actorUser: req.user,
    requestContext: req.context
  });
  return sendSettingsUpdate(req, res, result);
};

exports.updatePendingCustomDomain = async (req, res) => {
  const result = await tenantService.updatePendingCustomDomain({
    tenant: req.tenant,
    pendingCustomDomain: req.validatedBody.pendingCustomDomain,
    actorUser: req.user,
    requestContext: req.context
  });
  return sendSettingsUpdate(req, res, result);
};

exports.updateSubdomain = async (req, res) => {
  const tenant = await tenantService.updateSubdomain({
    tenant: req.tenant,
    subdomain: req.validatedBody.subdomain,
    actorUser: req.user,
    requestContext: req.context
  });
  return sendSuccess(res, { data: tenant, message: 'Subdominio atualizado com sucesso.', meta: { requestId: req.context.requestId } });
};
