const { z } = require('zod');

const importJobParamsSchema = z.object({
  importJobId: z.string().uuid()
});

const executeImportBodySchema = z.object({
  duplicatePolicy: z.enum(['ignore', 'update']).default('ignore')
});

const listImportsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

module.exports = {
  importJobParamsSchema,
  executeImportBodySchema,
  listImportsQuerySchema
};
