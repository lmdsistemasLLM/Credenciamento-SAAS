const { z } = require('zod');

const loginBodySchema = z.object({
  email: z.string().trim().email(),
  senha: z.string().min(1),
  // Empresa escolhida na tela quando o e-mail existe em mais de uma
  tenantSlug: z.string().trim().min(1).max(120).optional()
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
