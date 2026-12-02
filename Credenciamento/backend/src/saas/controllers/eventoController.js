const { sendSuccess } = require('../../shared/http/apiResponse');
const eventService = require('../services/eventService');

exports.listarEventos = async (req, res) => {
  const result = await eventService.listEvents({
    tenantId: req.tenantId,
    query: req.validatedQuery,
    requestId: req.context.requestId
  });

  return sendSuccess(res, {
    data: result.items,
    message: '',
    meta: result.meta
  });
};

exports.criarEvento = async (req, res) => {
  const event = await eventService.createEvent({
    tenantId: req.tenantId,
    payload: req.validatedBody,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    statusCode: 201,
    data: event,
    message: 'Evento criado com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.duplicarEvento = async (req, res) => {
  const result = await eventService.duplicateEvent({
    tenantId: req.tenantId,
    publicId: req.validatedParams.id,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    statusCode: 201,
    data: result,
    message: 'Evento duplicado com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.obterEvento = async (req, res) => {
  const event = await eventService.getEventByPublicId({
    tenantId: req.tenantId,
    publicId: req.validatedParams.id
  });

  return sendSuccess(res, {
    data: event,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.atualizarEvento = async (req, res) => {
  const event = await eventService.updateEvent({
    tenantId: req.tenantId,
    publicId: req.validatedParams.id,
    payload: req.validatedBody,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: event,
    message: 'Evento atualizado com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.cancelarEvento = async (req, res) => {
  const event = await eventService.cancelEvent({
    tenantId: req.tenantId,
    publicId: req.validatedParams.id,
    payload: req.validatedBody,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: event,
    message: 'Evento cancelado com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};

exports.excluirEvento = async (req, res) => {
  const result = await eventService.deleteEvent({
    tenantId: req.tenantId,
    publicId: req.validatedParams.id,
    actorUser: req.user,
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: result,
    message: 'Evento excluido com sucesso.',
    meta: {
      requestId: req.context.requestId
    }
  });
};
