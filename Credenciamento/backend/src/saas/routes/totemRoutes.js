const express = require('express');
const router = express.Router();
const tenantMiddleware = require('../middlewares/tenantMiddleware');
const totemController = require('../controllers/totemController');
const validateRequest = require('../../shared/http/validateRequest');
const asyncHandler = require('../../shared/http/asyncHandler');
const {
  totemPublicConfigParamsSchema,
  publicLabelPreviewBodySchema,
  totemCheckinBodySchema,
  reprintLabelBodySchema
} = require('../validators/totemSchemas');

router.use(tenantMiddleware());

router.get(
  '/config/:eventId',
  validateRequest({ params: totemPublicConfigParamsSchema }),
  asyncHandler(totemController.getPublicConfiguration)
);

router.post(
  '/checkin',
  validateRequest({ body: totemCheckinBodySchema }),
  asyncHandler(totemController.registerCheckin)
);

router.post(
  '/reprint',
  validateRequest({ body: reprintLabelBodySchema }),
  asyncHandler(totemController.reprintLabel)
);

router.post(
  '/label-preview',
  validateRequest({ body: publicLabelPreviewBodySchema }),
  asyncHandler(totemController.previewLabel)
);

module.exports = router;
