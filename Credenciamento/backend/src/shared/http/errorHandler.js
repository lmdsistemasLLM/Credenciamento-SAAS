const { ZodError } = require('zod');
const {
  AppError,
  ValidationError
} = require('../errors');

const toValidationDetails = (issues) => {
  return issues.map((issue) => ({
    field: issue.path.join('.') || null,
    message: issue.message,
    code: issue.code
  }));
};

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const requestId = req.context?.requestId || null;

  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: 'A planilha excede o tamanho maximo permitido.',
      errors: [{ field: 'file', message: 'Envie um arquivo XLSX menor.', code: 'IMPORT_FILE_TOO_LARGE' }],
      code: 'IMPORT_FILE_TOO_LARGE',
      meta: { requestId }
    });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'O conteudo enviado excede o tamanho maximo permitido para salvar as configuracoes.',
      errors: [
        {
          field: null,
          message: 'Reduza o tamanho das imagens enviadas antes de salvar.',
          code: 'PAYLOAD_TOO_LARGE'
        }
      ],
      code: 'PAYLOAD_TOO_LARGE',
      meta: { requestId }
    });
  }

  if (error instanceof SyntaxError && error?.status === 400 && 'body' in error) {
    return res.status(400).json({
      success: false,
      message: 'O JSON enviado na requisicao esta invalido.',
      errors: [
        {
          field: null,
          message: 'Revise a estrutura enviada e tente novamente.',
          code: 'INVALID_JSON_BODY'
        }
      ],
      code: 'INVALID_JSON_BODY',
      meta: { requestId }
    });
  }

  if (error instanceof ZodError) {
    const validationError = new ValidationError(
      'Os dados enviados sao invalidos.',
      toValidationDetails(error.issues)
    );

    return res.status(validationError.statusCode).json({
      success: false,
      message: validationError.message,
      errors: validationError.details,
      code: validationError.code,
      meta: { requestId }
    });
  }

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
      errors: error.details,
      code: error.code,
      meta: { requestId }
    });
  }

  console.error('[UnhandledError]', {
    requestId,
    ip: req.ip || null,
    ips: req.ips || [],
    protocol: req.protocol || null,
    secure: Boolean(req.secure),
    effectiveClientIp: req.context?.ip || null,
    cloudflareClientIp: req.headers?.['cf-connecting-ip'] || null,
    forwardedFor: req.headers?.['x-forwarded-for'] || null,
    forwardedProto: req.headers?.['x-forwarded-proto'] || null,
    code: error.code || null,
    message: error.message,
    stack: error.stack
  });

  return res.status(500).json({
    success: false,
    message: 'Erro interno no servidor.',
    errors: [],
    code: 'INTERNAL_SERVER_ERROR',
    meta: { requestId }
  });
};

module.exports = errorHandler;
