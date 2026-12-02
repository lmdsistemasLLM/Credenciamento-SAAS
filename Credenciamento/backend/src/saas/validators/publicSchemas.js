const { z } = require('zod');

const getPublicInitQuerySchema = z.object({
  tenant: z.string().trim().optional(),
  event: z.string().uuid().optional()
});

const registerBodySchema = z.object({
  eventId: z.string().uuid(),
  formId: z.string().uuid(),
  data: z.record(z.string(), z.any())
});

module.exports = {
  getPublicInitQuerySchema,
  registerBodySchema
};
