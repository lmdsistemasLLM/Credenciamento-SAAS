const { z } = require('zod');

const loginBodySchema = z.object({
  email: z.string().email(),
  senha: z.string().min(1)
});

const refreshBodySchema = z.object({
  refreshToken: z.string().min(1).optional()
});

const revokeSessionParamsSchema = z.object({
  sessionPublicId: z.string().uuid()
});

module.exports = {
  loginBodySchema,
  refreshBodySchema,
  revokeSessionParamsSchema
};
