const resolveEventStatus = (event) => {
  if (event?.status) {
    return event.status;
  }

  if (!event?.isActive) {
    return 'draft';
  }

  if (event?.endsAt && new Date(event.endsAt) < new Date()) {
    return 'closed';
  }

  return 'active';
};

const resolveEventSlug = (event) => {
  return event?.slug || event?.publicId || null;
};

const buildAddressDto = (event) => {
  const source = event?.addressJson && typeof event.addressJson === 'object'
    ? event.addressJson
    : {};

  return {
    zipcode: source.zipcode || event?.postalCode || null,
    street: source.street || event?.addressLine || null,
    number: source.number || event?.addressNumber || null,
    district: source.district || event?.district || null,
    city: source.city || event?.city || null,
    state: source.state || event?.state || null,
    complement: source.complement || null,
    reference: source.reference || null
  };
};

const buildContactDto = (event) => {
  const source = event?.contactJson && typeof event.contactJson === 'object'
    ? event.contactJson
    : {};

  return {
    responsible: source.responsible || null,
    phone: source.phone || null,
    email: source.email || null
  };
};

const sanitizePublicLayoutConfiguration = (configuration) => {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    return configuration || {};
  }

  const next = JSON.parse(JSON.stringify(configuration));
  delete next.__publication;
  return next;
};

const buildPromotionalDto = (event) => {
  const promotional = event?.layout?.configuration?.customSettings?.promotional;
  const sidebarPosition = promotional?.sidebarPosition || promotional?.position || 'right';

  if (!promotional || typeof promotional !== 'object' || Array.isArray(promotional)) {
    return null;
  }

  return {
    displayType: promotional.displayType || 'none',
    adLayout: promotional.adLayout || 'sidebar_single',
    sidebarWidth: promotional.sidebarWidth || 260,
    sidebarHeight: promotional.sidebarHeight || 450,
    sidebarPosition,
    sponsorPosition: promotional.sponsorPosition || (sidebarPosition === 'left' ? 'right' : 'left'),
    position: sidebarPosition,
    ads: Array.isArray(promotional.ads) ? promotional.ads : [],
    sponsors: Array.isArray(promotional.sponsors) ? promotional.sponsors : []
  };
};

const toEventDto = (event) => {
  if (!event) {
    return null;
  }

  const eventId = event.publicId;
  const eventSlug = resolveEventSlug(event);
  const eventStatus = resolveEventStatus(event);
  const address = buildAddressDto(event);
  const contact = buildContactDto(event);

  return {
    id: eventId,
    eventId,
    publicToken: eventId,
    totemToken: eventId,
    slug: eventSlug,
    eventSlug,
    name: event.name,
    eventName: event.name,
    description: event.description,
    eventImageUrl: event.eventImageUrl || null,
    imageUrl: event.eventImageUrl || null,
    presentationImageUrl: event.eventImageUrl || null,
    status: eventStatus,
    eventStatus,
    startsAt: event.startsAt,
    eventStartAt: event.startsAt,
    endsAt: event.endsAt,
    eventEndAt: event.endsAt,
    isActive: event.isActive,
    eventMode: event.eventMode || 'in_person',
    postalCode: event.postalCode,
    addressLine: event.addressLine,
    addressNumber: event.addressNumber,
    district: event.district,
    city: event.city,
    state: event.state,
    address,
    addressJson: address,
    zipcode: address.zipcode,
    street: address.street,
    number: address.number,
    complement: address.complement,
    reference: address.reference,
    contact,
    contactJson: contact,
    contactResponsible: contact.responsible,
    contactPhone: contact.phone,
    contactEmail: contact.email,
    onlineUrl: event.onlineUrl,
    registrationsEnabled: Boolean(event.registrationsEnabled),
    registrationStartsAt: event.registrationStartsAt,
    registrationEndsAt: event.registrationEndsAt,
    participantLimit: event.participantLimit,
    autoApproveRegistrations: Boolean(event.autoApproveRegistrations),
    cancelReason: event.cancelReason,
    cancelInternalNote: event.cancelInternalNote,
    cancelledAt: event.cancelledAt,
    cancelledById: event.cancelledById,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt
  };
};

const toPublicEventDto = (event) => {
  return {
    ...toEventDto(event),
    promotional: buildPromotionalDto(event),
    layout: event.layout ? {
      id: event.layout.publicId,
      configuration: sanitizePublicLayoutConfiguration(event.layout.configuration)
    } : null,
    forms: (event.forms || []).map((form) => ({
      id: form.publicId,
      name: form.name,
      structureJson: form.structureJson
    }))
  };
};

module.exports = {
  toEventDto,
  toPublicEventDto
};
