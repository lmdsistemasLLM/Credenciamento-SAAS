const { ZodError } = require('zod');
const { ValidationError } = require('../errors');

const buildValidationError = (issues, message = 'Os dados enviados sao invalidos.', statusCode = 400) => {
  return new ValidationError(
    message,
    issues.map((issue) => ({
      field: issue.path.join('.') || null,
      message: issue.message,
      code: issue.code
    })),
    { statusCode }
  );
};

const validateRequest = (schemas = {}) => {
  return (req, res, next) => {
    try {
      if (schemas.params) {
        req.validatedParams = schemas.params.parse(req.params);
      }

      if (schemas.query) {
        req.validatedQuery = schemas.query.parse(req.query);
      }

      if (schemas.body) {
        req.validatedBody = schemas.body.parse(req.body);
      }

      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return next(buildValidationError(error.issues, schemas.validationMessage, schemas.validationStatusCode));
      }

      return next(error);
    }
  };
};

module.exports = validateRequest;
