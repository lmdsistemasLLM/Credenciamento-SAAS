const { sendSuccess } = require('../../shared/http/apiResponse');
const dashboardService = require('../services/dashboardService');

exports.getSummary = async (req, res) => {
  const summary = await dashboardService.getSummary({
    tenantId: req.tenantId,
    requestId: req.context.requestId
  });

  return sendSuccess(res, {
    data: summary,
    message: '',
    meta: {
      requestId: req.context.requestId
    }
  });
};
