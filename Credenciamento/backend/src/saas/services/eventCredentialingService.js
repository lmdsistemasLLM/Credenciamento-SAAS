const auditService = require('./auditService');
const eventRepository = require('../repositories/eventRepository');
const eventLayoutRepository = require('../repositories/eventLayoutRepository');
const formRepository = require('../repositories/formRepository');
const tenantSettingRepository = require('../repositories/tenantSettingRepository');
const { toEventDto } = require('../dtos/eventDto');
const { toTenantSettingsDto } = require('../dtos/tenantDto');
const { sanitizeTenantSettingsPayload } = require('../utils/tenantSettingsSanitizer');
const { NotFoundError, ConflictError } = require('../../shared/errors');

const DEFAULT_FORM_NAME_SUFFIX = 'Formulario publico';
const DEFAULT_PROMOTIONAL_WIDTH = 260;
const DEFAULT_PROMOTIONAL_HEIGHT = 450;
const ALLOWED_PROMOTIONAL_WIDTHS = [180, 220, 260, 300, 340, 380];
const ALLOWED_PROMOTIONAL_HEIGHTS = [250, 350, 450, 550, 650, 800];

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneObject(value, fallback = {}) {
  if (!isObject(value)) {
    return { ...fallback };
  }

  return JSON.parse(JSON.stringify(value));
}

function normalizePromotionalDimension(value, allowedValues, fallbackValue) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) && allowedValues.includes(numericValue)
    ? numericValue
    : fallbackValue;
}

function normalizePromotionalPosition(value) {
  return value === 'left' ? 'left' : 'right';
}

function normalizePromotionalSettings(promotional) {
  if (!isObject(promotional)) {
    return promotional;
  }

  const sidebarPosition = normalizePromotionalPosition(
    promotional.sidebarPosition || promotional.position
  );
  const requestedSponsorPosition = normalizePromotionalPosition(
    promotional.sponsorPosition || (sidebarPosition === 'left' ? 'right' : 'left')
  );

  const normalizedPromotional = {
    ...cloneObject(promotional),
    displayType: ['none', 'ads', 'sponsors', 'both'].includes(promotional.displayType)
      ? promotional.displayType
      : 'none',
    adLayout: promotional.adLayout === 'sidebar_multiple'
      ? 'sidebar_multiple'
      : 'sidebar_single',
    sidebarWidth: normalizePromotionalDimension(
      promotional.sidebarWidth,
      ALLOWED_PROMOTIONAL_WIDTHS,
      DEFAULT_PROMOTIONAL_WIDTH
    ),
    sidebarHeight: normalizePromotionalDimension(
      promotional.sidebarHeight,
      ALLOWED_PROMOTIONAL_HEIGHTS,
      DEFAULT_PROMOTIONAL_HEIGHT
    ),
    sidebarPosition,
    sponsorPosition: promotional.displayType === 'both' && requestedSponsorPosition === sidebarPosition
      ? (sidebarPosition === 'left' ? 'right' : 'left')
      : requestedSponsorPosition
  };

  delete normalizedPromotional.position;

  return normalizedPromotional;
}

function mergeCredentialingSettings(baseSettings, eventLayoutConfiguration, formItems) {
  const tenantSettings = cloneObject(baseSettings);
  const layoutSettings = cloneObject(eventLayoutConfiguration);
  const tenantCustomSettings = cloneObject(tenantSettings.customSettings);
  const layoutCustomSettings = cloneObject(layoutSettings.customSettings);

  return {
    ...tenantSettings,
    ...layoutSettings,
    id: layoutSettings.id || tenantSettings.id || null,
    updatedAt: layoutSettings.updatedAt || tenantSettings.updatedAt || null,
    brandingSettings: {
      ...cloneObject(tenantSettings.brandingSettings),
      ...cloneObject(layoutSettings.brandingSettings)
    },
    customSettings: {
      ...tenantCustomSettings,
      ...layoutCustomSettings,
      publicPage: {
        ...cloneObject(tenantCustomSettings.publicPage),
        ...cloneObject(layoutCustomSettings.publicPage)
      },
      colors: {
        ...cloneObject(tenantCustomSettings.colors),
        ...cloneObject(layoutCustomSettings.colors)
      },
      registrationForm: {
        items: Array.isArray(formItems)
          ? formItems
          : Array.isArray(layoutCustomSettings.registrationForm?.items)
            ? layoutCustomSettings.registrationForm.items
            : Array.isArray(tenantCustomSettings.registrationForm?.items)
              ? tenantCustomSettings.registrationForm.items
              : []
      }
    }
  };
}

function buildLayoutConfiguration(payload) {
  const nextPayload = sanitizeTenantSettingsPayload(payload);
  const registrationForm = nextPayload?.customSettings?.registrationForm;
  const customSettings = {
    ...(nextPayload?.customSettings || {})
  };

  if (isObject(customSettings.promotional)) {
    customSettings.promotional = normalizePromotionalSettings(customSettings.promotional);
  }

  if (registrationForm) {
    delete customSettings.registrationForm;
  }

  return {
    ...nextPayload,
    customSettings
  };
}

function resolveFormItems(payload, fallbackItems = []) {
  const rawItems = payload?.customSettings?.registrationForm?.items;
  if (Array.isArray(rawItems)) {
    return rawItems;
  }

  return Array.isArray(fallbackItems) ? fallbackItems : [];
}

function buildFormName(event) {
  return `${event.name || 'Evento'} - ${DEFAULT_FORM_NAME_SUFFIX}`;
}


const PUBLICATION_META_KEY = '__publication';
const PUBLICATION_SCHEMA_VERSION = 1;

function cloneJsonValue(value, fallback = null) {
  if (value === undefined || value === null) return fallback;
  return JSON.parse(JSON.stringify(value));
}

function stripPublicationMetadata(configuration) {
  const next = cloneObject(configuration);
  delete next[PUBLICATION_META_KEY];
  return next;
}

function resolvePublicationEnvelope(configuration) {
  const raw = isObject(configuration?.[PUBLICATION_META_KEY])
    ? cloneObject(configuration[PUBLICATION_META_KEY])
    : {};
  const credentialing = isObject(raw.credentialing)
    ? cloneObject(raw.credentialing)
    : {};

  return { raw, credentialing };
}

function resolveActiveFormItems(event) {
  const activeForm = event?.forms?.find((form) => form.isActive && !form.deletedAt)
    || event?.forms?.[0]
    || null;

  if (!activeForm) return [];
  if (Array.isArray(activeForm?.structureJson?.items)) return activeForm.structureJson.items;
  if (Array.isArray(activeForm?.structureJson)) return activeForm.structureJson;
  return [];
}

function resolveCredentialingDraft(configuration) {
  const { credentialing } = resolvePublicationEnvelope(configuration);
  const draft = isObject(credentialing.draft) ? credentialing.draft : null;

  if (!draft) return null;

  return {
    layoutConfiguration: cloneObject(draft.layoutConfiguration),
    formItems: Array.isArray(draft.formItems) ? cloneJsonValue(draft.formItems, []) : []
  };
}

function buildCredentialingPublicationDto(configuration) {
  const { credentialing } = resolvePublicationEnvelope(configuration);
  const hasDraft = Boolean(isObject(credentialing.draft));

  return {
    status: hasDraft ? 'draft' : 'published',
    hasDraft,
    draftSavedAt: credentialing.draftSavedAt || null,
    publishedAt: credentialing.publishedAt || null,
    revision: Number(credentialing.revision || 0),
    publishedRevision: Number(credentialing.publishedRevision || 0)
  };
}

function buildConfigurationWithCredentialingDraft({ currentConfiguration, layoutConfiguration, formItems, actorUserId }) {
  const publishedConfiguration = stripPublicationMetadata(currentConfiguration);
  const { raw, credentialing } = resolvePublicationEnvelope(currentConfiguration);
  const revision = Number(credentialing.revision || 0) + 1;
  const now = new Date().toISOString();

  return {
    ...publishedConfiguration,
    [PUBLICATION_META_KEY]: {
      ...raw,
      schemaVersion: PUBLICATION_SCHEMA_VERSION,
      credentialing: {
        ...credentialing,
        revision,
        hasDraft: true,
        draftSavedAt: now,
        draftSavedById: actorUserId || null,
        draft: {
          layoutConfiguration: cloneObject(layoutConfiguration),
          formItems: cloneJsonValue(formItems, [])
        }
      }
    }
  };
}

function buildPublishedCredentialingConfiguration({ currentConfiguration, draft, actorUserId }) {
  const { raw, credentialing } = resolvePublicationEnvelope(currentConfiguration);
  const publishedRevision = Number(credentialing.revision || 1);
  const now = new Date().toISOString();

  return {
    ...cloneObject(draft.layoutConfiguration),
    [PUBLICATION_META_KEY]: {
      ...raw,
      schemaVersion: PUBLICATION_SCHEMA_VERSION,
      credentialing: {
        ...credentialing,
        hasDraft: false,
        draft: null,
        publishedAt: now,
        publishedById: actorUserId || null,
        publishedRevision
      }
    }
  };
}

class EventCredentialingService {
  async getEventConfiguration({ tenant, eventPublicId }) {
    const event = await eventRepository.findWithConfigByPublicIdAndTenantId(
      eventPublicId,
      tenant.id
    );

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const tenantSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const baseSettings = toTenantSettingsDto(tenantSettings) || {};
    const currentConfiguration = cloneObject(event.layout?.configuration);
    const publishedConfiguration = stripPublicationMetadata(currentConfiguration);
    const draft = resolveCredentialingDraft(currentConfiguration);
    const formItems = draft?.formItems || resolveActiveFormItems(event);
    const layoutConfiguration = draft?.layoutConfiguration || publishedConfiguration;
    const publication = buildCredentialingPublicationDto(currentConfiguration);

    const settings = mergeCredentialingSettings(
      {
        ...baseSettings,
        id: baseSettings.id || null,
        updatedAt: baseSettings.updatedAt || null
      },
      {
        ...layoutConfiguration,
        id: event.layout?.publicId || null,
        updatedAt: publication.hasDraft
          ? publication.draftSavedAt
          : event.layout?.updatedAt || null
      },
      formItems
    );

    return {
      event: toEventDto(event),
      settings,
      publication,
      hasEventLayout: Boolean(event.layout),
      hasEventForm: Boolean(event.forms?.length)
    };
  }

  async updateEventConfiguration({
    tenant,
    eventPublicId,
    payload,
    actorUser,
    requestContext
  }) {
    const event = await eventRepository.findWithConfigByPublicIdAndTenantId(
      eventPublicId,
      tenant.id
    );

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const currentConfiguration = cloneObject(event.layout?.configuration);
    const layoutConfiguration = buildLayoutConfiguration(payload);
    const formItems = resolveFormItems(payload, resolveActiveFormItems(event));
    const nextConfiguration = buildConfigurationWithCredentialingDraft({
      currentConfiguration,
      layoutConfiguration,
      formItems,
      actorUserId: actorUser?.id || null
    });

    const updatedLayout = await eventLayoutRepository.upsertByEventId({
      eventId: event.id,
      tenantId: tenant.id,
      configuration: nextConfiguration,
      actorUserId: actorUser?.id || null
    });

    await auditService.log({
      action: 'EVENT_CREDENTIALING_DRAFT_SAVED',
      entityName: 'event_credentialing',
      entityPublicId: event.publicId,
      beforeData: {
        publication: buildCredentialingPublicationDto(currentConfiguration)
      },
      afterData: {
        publication: buildCredentialingPublicationDto(updatedLayout.configuration)
      },
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    const tenantSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const settings = mergeCredentialingSettings(
      {
        ...(toTenantSettingsDto(tenantSettings) || {}),
        id: tenantSettings?.publicId || null,
        updatedAt: tenantSettings?.updatedAt || null
      },
      {
        ...layoutConfiguration,
        id: updatedLayout?.publicId || null,
        updatedAt: updatedLayout?.updatedAt || null
      },
      formItems
    );

    return {
      message: 'Rascunho salvo com sucesso. A pagina publica ainda nao foi alterada.',
      event: toEventDto(event),
      settings,
      publication: buildCredentialingPublicationDto(updatedLayout.configuration)
    };
  }

  async publishEventConfiguration({
    tenant,
    eventPublicId,
    actorUser,
    requestContext
  }) {
    const event = await eventRepository.findWithConfigByPublicIdAndTenantId(
      eventPublicId,
      tenant.id
    );

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const currentConfiguration = cloneObject(event.layout?.configuration);
    const draft = resolveCredentialingDraft(currentConfiguration);

    if (!draft) {
      throw new ConflictError(
        'Nao existe rascunho pendente para publicar.',
        [],
        { code: 'EVENT_CREDENTIALING_DRAFT_NOT_FOUND' }
      );
    }

    const nextConfiguration = buildPublishedCredentialingConfiguration({
      currentConfiguration,
      draft,
      actorUserId: actorUser?.id || null
    });

    const previousForm = event.forms.find((form) => form.isActive && !form.deletedAt)
      || event.forms[0]
      || null;

    const updatedLayout = await eventLayoutRepository.upsertByEventId({
      eventId: event.id,
      tenantId: tenant.id,
      configuration: nextConfiguration,
      actorUserId: actorUser?.id || null
    });

    const updatedForm = await formRepository.upsertPrimaryByEventId({
      eventId: event.id,
      tenantId: tenant.id,
      name: buildFormName(event),
      structureJson: {
        items: Array.isArray(draft.formItems) ? draft.formItems : []
      },
      actorUserId: actorUser?.id || null
    });

    await auditService.log({
      action: 'EVENT_CREDENTIALING_PUBLISHED',
      entityName: 'event_credentialing',
      entityPublicId: event.publicId,
      beforeData: {
        layout: stripPublicationMetadata(currentConfiguration),
        form: previousForm,
        publication: buildCredentialingPublicationDto(currentConfiguration)
      },
      afterData: {
        layout: stripPublicationMetadata(updatedLayout.configuration),
        form: updatedForm,
        publication: buildCredentialingPublicationDto(updatedLayout.configuration)
      },
      tenantId: tenant.id,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    const tenantSettings = await tenantSettingRepository.findByTenantId(tenant.id);
    const settings = mergeCredentialingSettings(
      {
        ...(toTenantSettingsDto(tenantSettings) || {}),
        id: tenantSettings?.publicId || null,
        updatedAt: tenantSettings?.updatedAt || null
      },
      {
        ...stripPublicationMetadata(updatedLayout.configuration),
        id: updatedLayout?.publicId || null,
        updatedAt: updatedLayout?.updatedAt || null
      },
      Array.isArray(updatedForm?.structureJson?.items) ? updatedForm.structureJson.items : []
    );

    return {
      message: 'Configuracao publicada com sucesso.',
      event: toEventDto(event),
      settings,
      publication: buildCredentialingPublicationDto(updatedLayout.configuration)
    };
  }
}

module.exports = new EventCredentialingService();
