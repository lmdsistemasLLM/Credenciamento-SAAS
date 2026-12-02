const AppError = require('./AppError');

class ValidationError extends AppError {
  constructor(message = 'Falha na validacao da requisicao.', details = [], options = {}) {
    super(message, {
      code: options.code || 'VALIDATION_ERROR',
      statusCode: options.statusCode || 400,
      details,
      expose: options.expose
    });
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Autenticacao invalida ou expirada.', details = [], options = {}) {
    super(message, {
      code: options.code || 'AUTHENTICATION_ERROR',
      statusCode: options.statusCode || 401,
      details,
      expose: options.expose
    });
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Voce nao possui permissao para esta acao.', details = [], options = {}) {
    super(message, {
      code: options.code || 'AUTHORIZATION_ERROR',
      statusCode: options.statusCode || 403,
      details,
      expose: options.expose
    });
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Recurso nao encontrado.', details = [], options = {}) {
    super(message, {
      code: options.code || 'NOT_FOUND',
      statusCode: options.statusCode || 404,
      details,
      expose: options.expose
    });
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflito de dados detectado.', details = [], options = {}) {
    super(message, {
      code: options.code || 'CONFLICT',
      statusCode: options.statusCode || 409,
      details,
      expose: options.expose
    });
  }
}

class BusinessRuleError extends AppError {
  constructor(message = 'Nao foi possivel concluir a operacao.', details = [], options = {}) {
    super(message, {
      code: options.code || 'BUSINESS_RULE_ERROR',
      statusCode: options.statusCode || 422,
      details,
      expose: options.expose
    });
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  BusinessRuleError
};
