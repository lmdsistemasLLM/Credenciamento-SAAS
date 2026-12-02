const { z } = require('zod');

const MAX_BASE64_ASSET_LENGTH = 4_200_000;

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

const nullableTrimmedStringSchema = z
  .string()
  .trim()
  .max(5000)
  .or(z.literal(''))
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined || value === null) {
      return value;
    }

    const trimmedValue = value.trim();
    return trimmedValue || null;
  });

const assetReferenceSchema = z
  .string()
  .trim()
  .max(MAX_BASE64_ASSET_LENGTH, 'O arquivo enviado e grande demais para ser salvo.')
  .or(z.literal(''))
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined || value === null) {
      return value;
    }

    const trimmedValue = value.trim();
    return trimmedValue || null;
  })
  .refine(isAssetReference, {
    message: 'Informe uma URL valida ou uma imagem enviada pelo upload.'
  });

const brandingSettingsSchema = z.object({
  companyName: nullableTrimmedStringSchema,
  tagline: nullableTrimmedStringSchema,
  primaryColor: nullableTrimmedStringSchema,
  secondaryColor: nullableTrimmedStringSchema,
  accentColor: nullableTrimmedStringSchema,
  menuColor: nullableTrimmedStringSchema,
  buttonColor: nullableTrimmedStringSchema
}).partial().passthrough();

const publicPageSchema = z.object({
  publicPageLayout: z.enum(['classic', 'full-banner', 'corporate']).optional(),
  bannerUrl: assetReferenceSchema,
  backgroundType: z.enum(['color', 'image', 'gradient']).optional(),
  backgroundColor: nullableTrimmedStringSchema,
  backgroundImageUrl: assetReferenceSchema,
  backgroundGradientFrom: nullableTrimmedStringSchema,
  backgroundGradientTo: nullableTrimmedStringSchema,
  eventTitle: nullableTrimmedStringSchema,
  eventDescription: nullableTrimmedStringSchema,
  ctaLabel: nullableTrimmedStringSchema,
  formTitle: nullableTrimmedStringSchema,
  formDescription: nullableTrimmedStringSchema,
  sponsors: z.object({
    enabled: z.boolean().optional(),
    position: z.enum(['left', 'right', 'both', 'footer']).optional(),
    imageUrl: assetReferenceSchema,
    linkUrl: nullableTrimmedStringSchema,
    altText: nullableTrimmedStringSchema
  }).partial().passthrough().optional()
}).partial().passthrough();

const formItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  kind: z.enum(['field', 'structure']).optional(),
  type: z.string().trim().min(1, 'O tipo do campo e obrigatorio.'),
  name: nullableTrimmedStringSchema,
  label: nullableTrimmedStringSchema,
  title: nullableTrimmedStringSchema,
  content: nullableTrimmedStringSchema,
  subtitle: nullableTrimmedStringSchema,
  placeholder: nullableTrimmedStringSchema,
  description: nullableTrimmedStringSchema,
  helpText: nullableTrimmedStringSchema,
  required: z.boolean().optional(),
  numericOnly: z.boolean().optional(),
  hidden: z.boolean().optional(),
  visible: z.boolean().optional(),
  readOnly: z.boolean().optional(),
  size: nullableTrimmedStringSchema,
  position: nullableTrimmedStringSchema,
  icon: nullableTrimmedStringSchema,
  mask: nullableTrimmedStringSchema,
  validation: nullableTrimmedStringSchema,
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  minLength: z.union([z.string(), z.number(), z.null()]).optional(),
  maxLength: z.union([z.string(), z.number(), z.null()]).optional(),
  min: z.union([z.string(), z.number(), z.null()]).optional(),
  max: z.union([z.string(), z.number(), z.null()]).optional(),
  accept: nullableTrimmedStringSchema,
  options: z.array(z.string().trim().min(1, 'As opcoes do campo nao podem estar vazias.')).optional()
}).passthrough();

const registrationFormSchema = z.object({
  items: z.array(formItemSchema, {
    invalid_type_error: 'A estrutura do formulario deve ser uma lista de campos.'
  }).max(500, 'A estrutura do formulario excede o limite de campos suportado.')
}).passthrough();

const nullableUrlSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return value;
    if (typeof value === 'string') {
      const trimmedValue = value.trim();
      return trimmedValue || null;
    }
    return value;
  },
  z.string().url('Informe uma URL válida.').nullable().optional()
);

const promotionalAdSchema = z.object({
  id: nullableTrimmedStringSchema,
  imageUrl: assetReferenceSchema,
  title: nullableTrimmedStringSchema,
  targetUrl: nullableUrlSchema,
  altText: nullableTrimmedStringSchema,
  position: z.enum(['left', 'right']).optional(),
  openInNewTab: z.boolean().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  startsAt: nullableTrimmedStringSchema,
  endsAt: nullableTrimmedStringSchema
}).passthrough();

const promotionalSponsorSchema = z.object({
  id: nullableTrimmedStringSchema,
  name: nullableTrimmedStringSchema,
  logoUrl: assetReferenceSchema,
  targetUrl: nullableUrlSchema,
  tier: nullableTrimmedStringSchema,
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional()
}).passthrough();

const promotionalSettingsSchema = z.object({
  displayType: z.enum(['none', 'ads', 'sponsors', 'both']).optional(),
  adLayout: z.enum(['sidebar_single', 'sidebar_multiple']).optional(),
  sidebarWidth: z.union([z.number().int().min(160).max(420), nullableTrimmedStringSchema]).optional(),
  sidebarHeight: z.union([z.number().int().min(200).max(900), nullableTrimmedStringSchema]).optional(),
  sidebarPosition: z.enum(['left', 'right']).optional(),
  sponsorPosition: z.enum(['left', 'right']).optional(),
  position: z.enum(['left', 'right']).optional(),
  ads: z.array(promotionalAdSchema).optional(),
  sponsors: z.array(promotionalSponsorSchema).optional()
}).passthrough();

const adminSettingsSchema = z.object({
  branding: z.object({ logoUrl: assetReferenceSchema }).passthrough().optional(),
  domain: z.object({
    mode: z.enum(['platform', 'custom']).optional(),
    pendingCustomDomain: z.preprocess(
      (value) => typeof value === 'string' && !value.trim() ? null : value,
      z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Informe somente um hostname valido.').nullable().optional()
    ),
    status: nullableTrimmedStringSchema
  }).passthrough().optional()
}).passthrough();

const customSettingsSchema = z.object({
  publicPage: publicPageSchema.optional(),
  registrationForm: registrationFormSchema.optional(),
  colors: z.record(z.string(), z.string()).optional(),
  promotional: promotionalSettingsSchema.optional(),
  admin: adminSettingsSchema.optional()
}).passthrough();

const updateTenantSettingsBodySchema = z.object({
  brandingSettings: brandingSettingsSchema.optional(),
  logoUrl: assetReferenceSchema,
  faviconUrl: assetReferenceSchema,
  footerText: nullableTrimmedStringSchema,
  showWhiteLabel: z.boolean().optional(),
  senderEmail: z.string().email('Informe um e-mail valido.').optional().nullable(),
  whatsapp: nullableTrimmedStringSchema,
  socialLinks: z.record(z.string(), z.any()).optional(),
  timezone: nullableTrimmedStringSchema,
  locale: nullableTrimmedStringSchema,
  currency: nullableTrimmedStringSchema,
  dateFormat: nullableTrimmedStringSchema,
  timeFormat: nullableTrimmedStringSchema,
  nameFormat: nullableTrimmedStringSchema,
  theme: nullableTrimmedStringSchema,
  customSettings: customSettingsSchema.optional()
}).superRefine((value, context) => {
  if (Object.keys(value).length === 0) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: [],
      message: 'Informe ao menos um campo para atualizacao.'
    });
  }

  const items = value.customSettings?.registrationForm?.items || [];

  items.forEach((item, index) => {
    if (!item?.type) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customSettings', 'registrationForm', 'items', index, 'type'],
        message: 'Cada item do formulario precisa informar o tipo.'
      });
    }

    const isStructural = ['section', 'title', 'subtitle', 'separator'].includes(item?.type);
    if (!isStructural && !item?.label && !item?.name) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customSettings', 'registrationForm', 'items', index],
        message: 'Campos do formulario precisam de label ou nome interno.'
      });
    }

    if (['select', 'multiselect', 'radio'].includes(item?.type) && (!Array.isArray(item?.options) || item.options.length === 0)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customSettings', 'registrationForm', 'items', index, 'options'],
        message: 'Campos de escolha precisam de pelo menos uma opcao.'
      });
    }
  });
});

const updateTenantSubdomainBodySchema = z.object({
  subdomain: z.string().trim().toLowerCase().min(3).max(63).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Use apenas letras minusculas, numeros e hifen.')
});

const updateAdminBrandingBodySchema = z.object({
  logoUrl: assetReferenceSchema
}).strict().superRefine((value, context) => {
  if (!Object.prototype.hasOwnProperty.call(value, 'logoUrl')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['logoUrl'], message: 'Informe a logo, mesmo quando desejar remove-la.' });
  }
});

const updatePendingCustomDomainBodySchema = z.object({
  pendingCustomDomain: z.preprocess(
    (value) => typeof value === 'string' && !value.trim() ? null : value,
    z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Informe somente um hostname valido.').nullable()
  )
}).strict();

module.exports = {
  updateAdminBrandingBodySchema,
  updatePendingCustomDomainBodySchema,
  updateTenantSubdomainBodySchema,
  updateTenantSettingsBodySchema
};
