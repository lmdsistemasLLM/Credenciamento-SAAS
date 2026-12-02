const { z } = require('zod');

const emptyStringToNull = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
};

const nullableTrimmedString = z.preprocess(
  emptyStringToNull,
  z.string().trim().min(1).nullable().optional()
);

const nullableDatetime = z.preprocess(
  emptyStringToNull,
  z.string().datetime().nullable().optional()
);

function isAssetReference(value) {
  if (!value) {
    return true;
  }

  if (typeof value !== 'string') {
    return false;
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return true;
  }

  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmedValue)) {
    return true;
  }

  try {
    const parsedUrl = new URL(trimmedValue);
    return ['http:', 'https:'].includes(parsedUrl.protocol);
  } catch {
    return false;
  }
}

const nullableAssetReference = z.preprocess(
  emptyStringToNull,
  z.string().trim().nullable().optional()
).refine(isAssetReference, {
  message: 'Informe uma URL válida ou uma imagem enviada pelo upload.'
});

const nullablePositiveInt = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') return Number(value);
  return value;
}, z.number().int().positive().nullable().optional());

const eventStatusSchema = z.enum(['draft', 'active', 'closed', 'cancelled']);
const eventModeSchema = z.enum(['in_person', 'online']);

const listEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  orderBy: z.enum(['createdAt', 'name', 'startsAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc')
});

const eventParamsSchema = z.object({
  id: z.string().uuid()
});

const cancelEventBodySchema = z.object({
  motivo: z.string().trim().min(1, 'Informe o motivo do cancelamento.'),
  observacaoInterna: nullableTrimmedString,
  confirmarCancelamento: z.literal(true, {
    errorMap: () => ({
      message: 'Confirme que voce esta ciente do cancelamento.'
    })
  })
});

const eventBodySchema = z.object({
  nome: z.string().trim().min(1),
  descricao: nullableTrimmedString,
  status: eventStatusSchema.default('active'),
  imagemEvento: nullableAssetReference,
  dataInicio: nullableDatetime,
  dataFim: nullableDatetime,
  modalidade: eventModeSchema.default('in_person'),
  cep: nullableTrimmedString,
  rua: nullableTrimmedString,
  numero: nullableTrimmedString,
  bairro: nullableTrimmedString,
  cidade: nullableTrimmedString,
  estado: nullableTrimmedString,
  complemento: nullableTrimmedString,
  referencia: nullableTrimmedString,
  linkEvento: z.preprocess(
    emptyStringToNull,
    z.string().trim().url('Informe uma URL valida para o evento online.').nullable().optional()
  ),
  responsavelEvento: nullableTrimmedString,
  telefoneEvento: nullableTrimmedString,
  emailEvento: z.preprocess(
    emptyStringToNull,
    z.string().trim().email('Informe um e-mail valido para o contato do evento.').nullable().optional()
  ),
  permitirInscricoes: z.boolean().default(true),
  dataInicioInscricoes: nullableDatetime,
  dataFimInscricoes: nullableDatetime,
  limiteParticipantes: nullablePositiveInt,
  aprovacaoAutomatica: z.boolean().default(false)
}).superRefine((payload, context) => {
  if (payload.dataInicio && payload.dataFim && new Date(payload.dataFim) < new Date(payload.dataInicio)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dataFim'],
      message: 'A data final nao pode ser anterior ao inicio do evento.'
    });
  }

  if (
    payload.dataInicioInscricoes
    && payload.dataFimInscricoes
    && new Date(payload.dataFimInscricoes) < new Date(payload.dataInicioInscricoes)
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dataFimInscricoes'],
      message: 'A data final das inscricoes nao pode ser anterior ao inicio.'
    });
  }

  if (payload.modalidade === 'online' && !payload.linkEvento) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['linkEvento'],
      message: 'Informe o link do evento online.'
    });
  }
});

const createEventBodySchema = eventBodySchema;
const updateEventBodySchema = eventBodySchema;

module.exports = {
  eventParamsSchema,
  cancelEventBodySchema,
  listEventsQuerySchema,
  createEventBodySchema,
  updateEventBodySchema
};
