const express = require('express');
const {
  createLicenseTenantSyncService,
  isValidSyncToken
} = require('./licenseTenantSyncService');
const licenseTenantRepository = require('./licenseTenantRepository');

// POST /api/internal/license-control/tenants/sync
// Chamado pelo License Control (servidor a servidor) com Authorization: Bearer <LICENSE_SYNC_TOKEN>.
const createLicenseTenantSyncRouter = ({
  service = createLicenseTenantSyncService({ repository: licenseTenantRepository }),
  getToken = () => process.env.LICENSE_SYNC_TOKEN
} = {}) => {
  const router = express.Router();

  router.post('/tenants/sync', async (req, res) => {
    if (!getToken()) {
      return res.status(503).json({ success: false, errors: ['LICENSE_SYNC_TOKEN nao configurado neste servidor.'] });
    }

    if (!isValidSyncToken(req.headers.authorization, getToken())) {
      return res.status(401).json({ success: false, errors: ['Token invalido.'] });
    }

    try {
      const result = await service.sync(req.body);
      if (result.success) {
        console.info('[LicenseTenantSync]', { tenantId: req.body?.tenant_id || null, action: result.action });
      }
      return res.status(result.success ? 200 : 422).json(result);
    } catch (error) {
      console.error('[LicenseTenantSync]', error.message);
      return res.status(500).json({ success: false, errors: ['Falha ao salvar a empresa.'] });
    }
  });

  return router;
};

module.exports = createLicenseTenantSyncRouter;
