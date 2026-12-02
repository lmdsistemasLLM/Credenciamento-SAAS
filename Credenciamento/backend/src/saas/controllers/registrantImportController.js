const { sendSuccess } = require('../../shared/http/apiResponse');
const importService = require('../services/registrantImportService');

exports.downloadTemplate = async (req, res) => {
  const buffer = await importService.template();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="modelo-importacao-credenciados.xlsx"');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(buffer);
};

exports.validate = async (req, res) => sendSuccess(res, {
  statusCode: 201,
  data: await importService.validateFile({
    tenantId: req.tenantId,
    userId: req.user.id,
    eventPublicId: String(req.body?.eventId || ''),
    file: req.file,
    requestContext: req.context
  }),
  message: 'Planilha analisada com sucesso.',
  meta: { requestId: req.context.requestId }
});

exports.execute = async (req, res) => sendSuccess(res, {
  data: await importService.execute({
    tenantId: req.tenantId,
    userId: req.user.id,
    importJobId: req.validatedParams.importJobId,
    duplicatePolicy: req.validatedBody.duplicatePolicy,
    requestContext: req.context
  }),
  message: 'Importacao processada.',
  meta: { requestId: req.context.requestId }
});

exports.get = async (req, res) => sendSuccess(res, {
  data: await importService.get({ tenantId: req.tenantId, importJobId: req.validatedParams.importJobId }),
  meta: { requestId: req.context.requestId }
});

exports.list = async (req, res) => sendSuccess(res, {
  data: await importService.list({ tenantId: req.tenantId, limit: req.validatedQuery.limit }),
  meta: { requestId: req.context.requestId }
});

exports.downloadErrors = async (req, res) => {
  const buffer = await importService.errorsCsv({ tenantId: req.tenantId, importJobId: req.validatedParams.importJobId });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="erros-importacao-${req.validatedParams.importJobId}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(buffer);
};
