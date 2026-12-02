const { sendSuccess } = require('../../shared/http/apiResponse');
const totemService = require('../services/totemService');

exports.getDefaultLabelConfiguration = async (req, res) => {
  const result = await totemService.getDefaultLabelConfiguration({
    tenant: req.tenant
  });

  return sendSuccess(res, {
    data: result,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.saveDefaultLabelConfiguration = async (req, res) => {
  const result = await totemService.saveDefaultLabelConfiguration({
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

exports.getAdminConfiguration = async (req, res) => {
  const result = await totemService.getAdminConfiguration({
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

exports.saveAdminConfiguration = async (req, res) => {
  const result = await totemService.saveAdminConfiguration({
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

exports.publishAdminConfiguration = async (req, res) => {
  const result = await totemService.publishAdminConfiguration({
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

exports.previewLabel = async (req, res) => {
  const eventPublicId = req.validatedParams?.id || req.validatedBody?.eventId;
  const result = await totemService.previewLabel({
    tenant: req.tenant,
    eventPublicId,
    payload: req.validatedBody,
    useDraft: String(req.originalUrl || '').includes('/admin/')
  });

  return sendSuccess(res, {
    data: result,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.listAvailablePrinters = async (req, res) => {
  const result = await totemService.listAvailablePrinters();

  return sendSuccess(res, {
    data: result,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.savePrinterConfiguration = async (req, res) => {
  const result = await totemService.savePrinterConfiguration({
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

exports.printTest = async (req, res) => {
  const eventPublicId = req.validatedParams?.id || req.validatedBody?.eventId;
  const result = await totemService.printTest({
    tenant: req.tenant,
    eventPublicId,
    payload: req.validatedBody
  });

  return sendSuccess(res, {
    data: result,
    message: result.message || '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.testConnection = async (req, res) => {
  const eventPublicId = req.validatedParams?.id || req.validatedBody?.eventId;
  const result = await totemService.testConnection({
    tenant: req.tenant,
    eventPublicId,
    payload: req.validatedBody
  });

  return sendSuccess(res, {
    data: result,
    message: result.message || '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.getPublicConfiguration = async (req, res) => {
  const result = await totemService.getPublicConfiguration({
    tenant: req.tenant,
    eventPublicId: req.validatedParams.eventId
  });

  return sendSuccess(res, {
    data: result,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.registerCheckin = async (req, res) => {
  const result = await totemService.registerCheckin({
    tenant: req.tenant,
    payload: {
      ...req.validatedBody,
      device: req.validatedBody.device || req.context.device,
      source: req.validatedBody.source || 'totem_public'
    },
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

exports.reprintLabel = async (req, res) => {
  const result = await totemService.reprintLabel({
    tenant: req.tenant,
    payload: {
      ...req.validatedBody,
      device: req.validatedBody.device || req.context.device,
      source: req.validatedBody.source || 'totem_public_reprint'
    },
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: result,
    message: result.message || '',
    meta: {
      requestId: req.context.requestId
    }
  });
};
