const { sendSuccess } = require('../../shared/http/apiResponse');
const eventCredentialingService = require('../services/eventCredentialingService');

exports.getEventConfiguration = async (req, res) => {
  const result = await eventCredentialingService.getEventConfiguration({
    tenant: req.tenant,
    eventPublicId: req.validatedParams.id
  });

  return sendSuccess(res, {
    data: result,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.updateEventConfiguration = async (req, res) => {
  const result = await eventCredentialingService.updateEventConfiguration({
    tenant: req.tenant,
    eventPublicId: req.validatedParams.id,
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


exports.publishEventConfiguration = async (req, res) => {
  const result = await eventCredentialingService.publishEventConfiguration({
    tenant: req.tenant,
    eventPublicId: req.validatedParams.id,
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
