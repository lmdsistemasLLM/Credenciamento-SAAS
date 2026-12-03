const {
  buildPaginationMeta,
  sendSuccess
} = require('../../../shared/http/apiResponse');
const licenseConfigService = require('../services/licenseConfigService');
const licenseLogService = require('../services/licenseLogService');
const licenseValidationService = require('../services/licenseValidationService');
const {
  toLicenseConfigDto,
  toLicenseDataDto,
  toLicenseLogDto
} = require('../types/licenseDtos');

exports.getStatus = async (req, res) => {
  const status = await licenseValidationService.getStatus();

  return sendSuccess(res, {
    data: status,
    message: '',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.activate = async (req, res) => {
  const result = await licenseValidationService.activate({
    payload: req.validatedBody?.payload || {},
    requestContext: req.context,
    revealSensitive: false
  });

  return sendSuccess(res, {
    data: result,
    message: 'Licenca ativada com sucesso.',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.verify = async (req, res) => {
  const result = await licenseValidationService.verify({
    payload: req.validatedBody?.payload || {},
    force: req.validatedBody?.force || false,
    requestContext: req.context,
    revealSensitive: false
  });

  return sendSuccess(res, {
    data: result,
    message: 'Validacao da licenca concluida.',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.refresh = async (req, res) => {
  const result = await licenseValidationService.refresh({
    payload: req.validatedBody?.payload || {},
    force: req.validatedBody?.force || false,
    requestContext: req.context,
    revealSensitive: false
  });

  return sendSuccess(res, {
    data: result,
    message: 'Sincronizacao da licenca concluida.',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.getConfig = async (req, res) => {
  const config = await licenseConfigService.getCurrentConfig();

  return sendSuccess(res, {
    data: toLicenseConfigDto(config, { revealSensitive: true }),
    message: '',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.updateConfig = async (req, res) => {
  const config = await licenseConfigService.updateConfig(
    req.validatedBody,
    { requestContext: req.context }
  );
  await licenseValidationService.initialize();

  return sendSuccess(res, {
    data: {
      config: toLicenseConfigDto(config, { revealSensitive: true }),
      status: await licenseValidationService.getStatus({ revealSensitive: true })
    },
    message: 'Configuracao da licenca atualizada com sucesso.',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.getData = async (req, res) => {
  const data = await licenseValidationService.getCurrentLicenseData();

  return sendSuccess(res, {
    data: toLicenseDataDto(data, { revealSensitive: true }),
    message: '',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.getDiagnostics = async (req, res) => {
  const [config, licenseData, status] = await Promise.all([
    licenseConfigService.getCurrentConfig(),
    licenseValidationService.getCurrentLicenseData(),
    licenseValidationService.getStatus({ revealSensitive: true })
  ]);

  return sendSuccess(res, {
    data: {
      status,
      config: toLicenseConfigDto(config, { revealSensitive: true }),
      licenseData: toLicenseDataDto(licenseData, { revealSensitive: true })
    },
    message: '',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

exports.getLogs = async (req, res) => {
  const page = req.validatedQuery.page;
  const limit = req.validatedQuery.limit;
  const { items, total } = await licenseLogService.listPaginated({ page, limit });

  return sendSuccess(res, {
    data: items.map(toLicenseLogDto),
    message: '',
    meta: buildPaginationMeta({
      page,
      limit,
      total,
      requestId: req.context?.requestId || null
    })
  });
};

exports.clearCache = async (req, res) => {
  const result = await licenseValidationService.clearCache({
    requestContext: req.context
  });

  return sendSuccess(res, {
    data: result,
    message: 'Cache da licenca removido com sucesso.',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};

// GET /api/license/status: resumo sem dados sensiveis para a faixa de aviso e a tela de bloqueio.
exports.getPublicStatus = async (req, res) => {
  const { toPublicLicenseStatus } = require('../types/licensePublicStatus');
  const status = await licenseValidationService.getStatus();

  return sendSuccess(res, {
    data: toPublicLicenseStatus(status),
    message: '',
    meta: {
      requestId: req.context?.requestId || null
    }
  });
};
