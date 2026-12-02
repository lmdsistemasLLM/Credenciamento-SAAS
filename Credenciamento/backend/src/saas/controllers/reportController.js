const { buildPaginationMeta, sendSuccess } = require('../../shared/http/apiResponse');
const reportService = require('../services/reportService');

exports.getContext = async (req, res) => sendSuccess(res, {
  data: await reportService.getContext({ tenant: req.tenant, eventPublicId: req.validatedParams.id }),
  meta: { requestId: req.context.requestId }
});

exports.preview = async (req, res) => {
  const result = await reportService.preview({ tenant: req.tenant, eventPublicId: req.validatedParams.id, query: req.validatedQuery });
  return sendSuccess(res, {
    data: { context: result.context, fields: result.selectedFields, rows: result.rows },
    meta: buildPaginationMeta({ page: req.validatedQuery.page, limit: req.validatedQuery.limit, total: result.total, requestId: req.context.requestId })
  });
};

exports.exportCsv = async (req, res) => sendSuccess(res, {
  data: await reportService.exportCsv({ tenant: req.tenant, eventPublicId: req.validatedParams.id, payload: req.validatedBody }),
  meta: { requestId: req.context.requestId }
});
