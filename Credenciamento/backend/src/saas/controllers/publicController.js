const { sendSuccess } = require('../../shared/http/apiResponse');
const publicService = require('../services/publicService');

exports.getPublicData = async (req, res) => {
  const data = await publicService.getPublicInit({
    tenant: req.tenant,
    requestedEventId: req.validatedQuery.event || null
  });

  return sendSuccess(res, {
    data,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.inscrever = async (req, res) => {
  const result = await publicService.register({
    tenantId: req.tenantId,
    tenant: req.tenant,
    payload: req.validatedBody,
    request: req
  });

  return sendSuccess(res, {
    statusCode: 201,
    data: result,
    message: 'Inscricao realizada com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};
