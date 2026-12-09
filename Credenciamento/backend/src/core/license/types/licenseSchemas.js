const { z } = require('zod');
const {
  documentoValido,
  normalizarDocumento
} = require('../../../shared/documents/documento');

// CPF, CNPJ numerico ou CNPJ alfanumerico, com ou sem pontuacao. Gravado sem
// pontuacao e em maiusculas, como o License Control guarda.
const licenseDocumentSchema = z.string()
  .trim()
  .refine(documentoValido, {
    message: 'Informe um CPF ou CNPJ valido (o CNPJ pode ter letras).'
  })
  .transform(normalizarDocumento);

const licenseActionBodySchema = z.object({
  payload: z.record(z.string(), z.any()).optional(),
  force: z.boolean().optional()
}).default({});

const licenseConfigBodySchema = z.object({
  licenseApiUrl: z.string().url().optional(),
  licenseKey: z.string().min(1).optional(),
  licenseCnpj: licenseDocumentSchema.optional(),
  licenseProjectSlug: z.string().min(1).optional(),
  licenseCacheEncryptionKey: z.string().min(16).optional(),
  licenseOfflineMaxHours: z.coerce.number().int().min(1).max(720).optional(),
  environment: z.string().min(1).optional()
}).refine((value) => Object.keys(value).length > 0, {
  message: 'Informe ao menos um campo para atualizar a configuracao da licenca.'
});

const licenseLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

module.exports = {
  licenseDocumentSchema,
  licenseActionBodySchema,
  licenseConfigBodySchema,
  licenseLogsQuerySchema
};
