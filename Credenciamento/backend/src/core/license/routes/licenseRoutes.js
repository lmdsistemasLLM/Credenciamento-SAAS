const express = require('express');
const asyncHandler = require('../../../shared/http/asyncHandler');
const validateRequest = require('../../../shared/http/validateRequest');
const { authenticate } = require('../../../saas/middlewares/authMiddleware');
const licenseController = require('../controllers/licenseController');
const requireSuperAdmin = require('../middleware/requireSuperAdmin');
const {
  licenseActionBodySchema,
  licenseConfigBodySchema,
  licenseLogsQuerySchema
} = require('../types/licenseSchemas');

const router = express.Router();

router.get(
  '/status',
  asyncHandler(licenseController.getStatus)
);

router.use(authenticate);
router.use(requireSuperAdmin);

// Acoes que consultam o License Control: so o super-admin (evita estourar o limite de chamadas).
router.post(
  '/activate',
  validateRequest({ body: licenseActionBodySchema }),
  asyncHandler(licenseController.activate)
);

router.post(
  '/verify',
  validateRequest({ body: licenseActionBodySchema }),
  asyncHandler(licenseController.verify)
);

router.post(
  '/refresh',
  validateRequest({ body: licenseActionBodySchema }),
  asyncHandler(licenseController.refresh)
);


router.get(
  '/config',
  asyncHandler(licenseController.getConfig)
);

router.put(
  '/config',
  validateRequest({ body: licenseConfigBodySchema }),
  asyncHandler(licenseController.updateConfig)
);

router.get(
  '/data',
  asyncHandler(licenseController.getData)
);

router.get(
  '/diagnostics',
  asyncHandler(licenseController.getDiagnostics)
);

router.get(
  '/logs',
  validateRequest({ query: licenseLogsQuerySchema }),
  asyncHandler(licenseController.getLogs)
);

router.delete(
  '/cache',
  asyncHandler(licenseController.clearCache)
);

module.exports = router;
