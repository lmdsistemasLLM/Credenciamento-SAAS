const express = require('express');
const router = express.Router();
const tenantMiddleware = require('../middlewares/tenantMiddleware');
const tenantController = require('../controllers/tenantController');
const eventoController = require('../controllers/eventoController');
const eventCredentialingController = require('../controllers/eventCredentialingController');
const dashboardController = require('../controllers/dashboardController');
const totemController = require('../controllers/totemController');
const reportController = require('../controllers/reportController');
const registrantImportController = require('../controllers/registrantImportController');
const multer = require('multer');
const { authenticate, authorize } = require('../middlewares/authMiddleware');
const validateRequest = require('../../shared/http/validateRequest');
const asyncHandler = require('../../shared/http/asyncHandler');
const {
  updateAdminBrandingBodySchema,
  updatePendingCustomDomainBodySchema,
  updateTenantSettingsBodySchema,
  updateTenantSubdomainBodySchema
} = require('../validators/tenantSchemas');
const {
  eventParamsSchema,
  cancelEventBodySchema,
  listEventsQuerySchema,
  createEventBodySchema,
  updateEventBodySchema
} = require('../validators/eventSchemas');
const {
  defaultLabelConfigurationBodySchema,
  upsertTotemSettingsBodySchema,
  labelPreviewBodySchema,
  savePrinterConfigurationBodySchema,
  connectionTestBodySchema,
  connectionTestAliasBodySchema,
  printTestBodySchema,
  printTestAliasBodySchema
} = require('../validators/totemSchemas');
const {
  reportEventParamsSchema,
  reportQuerySchema,
  reportExportBodySchema
} = require('../validators/reportSchemas');
const {
  importJobParamsSchema,
  executeImportBodySchema,
  listImportsQuerySchema
} = require('../validators/importSchemas');

const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: Number(process.env.REGISTRANT_IMPORT_MAX_FILE_BYTES || 10 * 1024 * 1024) }
});

router.use(authenticate);
router.use(tenantMiddleware());

router.get(
  '/dashboard/summary',
  authorize([]),
  asyncHandler(dashboardController.getSummary)
);

router.get(
  '/imports/registrants/template',
  authorize(['credenciamento.importar']),
  asyncHandler(registrantImportController.downloadTemplate)
);

router.post(
  '/imports/registrants/validate',
  authorize(['credenciamento.importar']),
  importUpload.single('file'),
  asyncHandler(registrantImportController.validate)
);

router.post(
  '/imports/registrants/:importJobId/execute',
  authorize(['credenciamento.importar']),
  validateRequest({ params: importJobParamsSchema, body: executeImportBodySchema }),
  asyncHandler(registrantImportController.execute)
);

router.get(
  '/imports/registrants/:importJobId/errors',
  authorize(['credenciamento.importacao.baixar_erros']),
  validateRequest({ params: importJobParamsSchema }),
  asyncHandler(registrantImportController.downloadErrors)
);

router.get(
  '/imports/registrants/:importJobId',
  authorize(['credenciamento.importacao.visualizar']),
  validateRequest({ params: importJobParamsSchema }),
  asyncHandler(registrantImportController.get)
);

router.get(
  '/imports/registrants',
  authorize(['credenciamento.importacao.visualizar']),
  validateRequest({ query: listImportsQuerySchema }),
  asyncHandler(registrantImportController.list)
);

router.get(
  '/settings',
  authorize(['configuracao.visualizar']),
  asyncHandler(tenantController.getCurrentTenant)
);

router.put(
  '/settings',
  authorize(['configuracao.editar']),
  validateRequest({ body: updateTenantSettingsBodySchema }),
  asyncHandler(tenantController.updateSettings)
);

router.put(
  '/settings/domain/subdomain',
  authorize(['configuracao.editar']),
  validateRequest({ body: updateTenantSubdomainBodySchema }),
  asyncHandler(tenantController.updateSubdomain)
);

router.put(
  '/settings/admin-branding',
  authorize(['configuracao.editar']),
  validateRequest({ body: updateAdminBrandingBodySchema }),
  asyncHandler(tenantController.updateAdminBranding)
);

router.put(
  '/settings/domain/pending',
  authorize(['configuracao.editar']),
  validateRequest({ body: updatePendingCustomDomainBodySchema }),
  asyncHandler(tenantController.updatePendingCustomDomain)
);

router.get(
  '/reports/events/:id/context',
  authorize(['inscricao.visualizar']),
  validateRequest({ params: reportEventParamsSchema }),
  asyncHandler(reportController.getContext)
);

router.get(
  '/reports/events/:id/preview',
  authorize(['inscricao.visualizar']),
  validateRequest({ params: reportEventParamsSchema, query: reportQuerySchema }),
  asyncHandler(reportController.preview)
);

router.post(
  '/reports/events/:id/export/csv',
  authorize(['inscricao.exportar']),
  validateRequest({ params: reportEventParamsSchema, body: reportExportBodySchema }),
  asyncHandler(reportController.exportCsv)
);

router.get(
  '/credenciamento/eventos/:id',
  authorize(['evento.visualizar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(eventCredentialingController.getEventConfiguration)
);

router.put(
  '/credenciamento/eventos/:id',
  authorize(['layout.editar', 'formulario.editar']),
  validateRequest({ params: eventParamsSchema, body: updateTenantSettingsBodySchema }),
  asyncHandler(eventCredentialingController.updateEventConfiguration)
);

router.post(
  '/credenciamento/eventos/:id/publish',
  authorize(['layout.editar', 'formulario.editar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(eventCredentialingController.publishEventConfiguration)
);

router.get(
  '/totem/default-label',
  authorize(['configuracao.editar']),
  asyncHandler(totemController.getDefaultLabelConfiguration)
);

router.put(
  '/totem/default-label',
  authorize(['configuracao.editar']),
  validateRequest({ body: defaultLabelConfigurationBodySchema }),
  asyncHandler(totemController.saveDefaultLabelConfiguration)
);

router.get(
  '/totem/eventos/:id',
  authorize(['evento.visualizar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(totemController.getAdminConfiguration)
);

router.put(
  '/totem/eventos/:id',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema, body: upsertTotemSettingsBodySchema }),
  asyncHandler(totemController.saveAdminConfiguration)
);

router.post(
  '/totem/eventos/:id/publish',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(totemController.publishAdminConfiguration)
);

router.post(
  '/totem/eventos/:id/label-preview',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema, body: labelPreviewBodySchema }),
  asyncHandler(totemController.previewLabel)
);

router.get(
  '/totem/printers',
  authorize(['configuracao.editar']),
  asyncHandler(totemController.listAvailablePrinters)
);

router.post(
  '/totem/eventos/:id/printer',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema, body: savePrinterConfigurationBodySchema }),
  asyncHandler(totemController.savePrinterConfiguration)
);

router.post(
  '/totem/eventos/:id/printer/connection-test',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema, body: connectionTestBodySchema, validationMessage: 'Configuracao da impressora invalida.', validationStatusCode: 422 }),
  asyncHandler(totemController.testConnection)
);

router.post(
  '/totem/eventos/:id/printer/test',
  authorize(['configuracao.editar']),
  validateRequest({ params: eventParamsSchema, body: printTestBodySchema, validationMessage: 'Configuracao da impressora invalida.', validationStatusCode: 422 }),
  asyncHandler(totemController.printTest)
);

router.post(
  '/totem/printer/connection-test',
  authorize(['configuracao.editar']),
  validateRequest({ body: connectionTestAliasBodySchema, validationMessage: 'Configuracao da impressora invalida.', validationStatusCode: 422 }),
  asyncHandler(totemController.testConnection)
);

router.post(
  '/totem/printer/test',
  authorize(['configuracao.editar']),
  validateRequest({ body: printTestAliasBodySchema, validationMessage: 'Configuracao da impressora invalida.', validationStatusCode: 422 }),
  asyncHandler(totemController.printTest)
);

router.get(
  '/eventos',
  authorize(['evento.visualizar']),
  validateRequest({ query: listEventsQuerySchema }),
  asyncHandler(eventoController.listarEventos)
);

router.post(
  '/eventos',
  authorize(['evento.criar']),
  validateRequest({ body: createEventBodySchema }),
  asyncHandler(eventoController.criarEvento)
);

router.post(
  '/eventos/:id/duplicar',
  authorize(['evento.criar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(eventoController.duplicarEvento)
);

router.get(
  '/eventos/:id',
  authorize(['evento.visualizar']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(eventoController.obterEvento)
);

router.put(
  '/eventos/:id',
  authorize(['evento.editar']),
  validateRequest({ params: eventParamsSchema, body: updateEventBodySchema }),
  asyncHandler(eventoController.atualizarEvento)
);

router.post(
  '/eventos/:id/cancelar',
  authorize(['evento.editar']),
  validateRequest({ params: eventParamsSchema, body: cancelEventBodySchema }),
  asyncHandler(eventoController.cancelarEvento)
);

router.delete(
  '/eventos/:id',
  authorize(['evento.excluir']),
  validateRequest({ params: eventParamsSchema }),
  asyncHandler(eventoController.excluirEvento)
);

module.exports = router;
