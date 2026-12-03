const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const tenantMiddleware = require('../middlewares/tenantMiddleware');
const { authenticate } = require('../middlewares/authMiddleware');
const validateRequest = require('../../shared/http/validateRequest');
const asyncHandler = require('../../shared/http/asyncHandler');
const {
  loginBodySchema,
  refreshBodySchema,
  revokeSessionParamsSchema
} = require('../validators/authSchemas');

router.post(
  '/login',
  // Link unico: a empresa e opcional; sem ela o login descobre pelo e-mail
  tenantMiddleware({ required: false }),
  validateRequest({ body: loginBodySchema }),
  asyncHandler(authController.login)
);

router.post(
  '/refresh',
  tenantMiddleware(),
  validateRequest({ body: refreshBodySchema }),
  asyncHandler(authController.refresh)
);

router.post(
  '/logout',
  authenticate,
  tenantMiddleware(),
  asyncHandler(authController.logout)
);

router.get(
  '/sessions',
  authenticate,
  tenantMiddleware(),
  asyncHandler(authController.listSessions)
);

router.delete(
  '/sessions/:sessionPublicId',
  authenticate,
  tenantMiddleware(),
  validateRequest({ params: revokeSessionParamsSchema }),
  asyncHandler(authController.revokeSession)
);

module.exports = router;
