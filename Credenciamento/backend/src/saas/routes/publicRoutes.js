const express = require('express');
const router = express.Router();
const tenantMiddleware = require('../middlewares/tenantMiddleware');
const publicController = require('../controllers/publicController');
const validateRequest = require('../../shared/http/validateRequest');
const asyncHandler = require('../../shared/http/asyncHandler');
const {
  getPublicInitQuerySchema,
  registerBodySchema
} = require('../validators/publicSchemas');

router.use(tenantMiddleware());

router.get(
  '/init',
  validateRequest({ query: getPublicInitQuerySchema }),
  asyncHandler(publicController.getPublicData)
);

router.post(
  '/inscrever',
  validateRequest({ body: registerBodySchema }),
  asyncHandler(publicController.inscrever)
);

module.exports = router;
