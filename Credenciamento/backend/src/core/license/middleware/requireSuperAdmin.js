const {
  AuthenticationError,
  AuthorizationError
} = require('../../../shared/errors');

const requireSuperAdmin = (req, res, next) => {
  try {
    if (!req.user) {
      throw new AuthenticationError(
        'Autenticacao obrigatoria para acessar o painel de licenciamento.',
        [],
        { code: 'LICENSE_AUTH_REQUIRED' }
      );
    }

    if (req.user.role?.slug !== 'super-admin') {
      throw new AuthorizationError(
        'Apenas o Super Admin pode administrar o licenciamento.',
        [],
        { code: 'LICENSE_SUPER_ADMIN_REQUIRED' }
      );
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = requireSuperAdmin;
