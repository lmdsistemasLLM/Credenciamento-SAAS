const { z } = require('zod');

const reportEventParamsSchema = z.object({
  id: z.string().uuid()
});

const reportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(160).optional(),
  registrationStatus: z.string().trim().max(60).optional(),
  checkinStatus: z.enum(['all', 'checked_in', 'not_checked_in']).default('all'),
  registeredFrom: z.string().datetime().optional(),
  registeredTo: z.string().datetime().optional(),
  fields: z.string().trim().max(5000).optional(),
  sortBy: z.enum(['registeredAt', 'name', 'email', 'status']).default('registeredAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
});

const reportExportBodySchema = reportQuerySchema.omit({ page: true, limit: true }).extend({
  fields: z.array(z.string().trim().min(1).max(160)).min(1).max(100)
});

module.exports = {
  reportEventParamsSchema,
  reportQuerySchema,
  reportExportBodySchema
};
