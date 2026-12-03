const auditService = require('./auditService');
const eventRepository = require('../repositories/eventRepository');
const registrantRepository = require('../repositories/registrantRepository');
const checkinRepository = require('../repositories/checkinRepository');
const { buildPaginationMeta } = require('../../shared/http/apiResponse');
const { toEventDto, toPublicEventDto } = require('../dtos/eventDto');
const { ConflictError, NotFoundError } = require('../../shared/errors');

const buildAddressPayload = (payload) => {
  return {
    zipcode: payload.cep || null,
    street: payload.rua || null,
    number: payload.numero || null,
    district: payload.bairro || null,
    city: payload.cidade || null,
    state: payload.estado || null,
    complement: payload.complemento || null,
    reference: payload.referencia || null
  };
};

const buildContactPayload = (payload) => {
  return {
    responsible: payload.responsavelEvento || null,
    phone: payload.telefoneEvento || null,
    email: payload.emailEvento || null
  };
};

const mapEventPayloadToPersistence = (payload, actorUserId = null) => {
  const addressJson = buildAddressPayload(payload);
  const contactJson = buildContactPayload(payload);

  return {
    name: payload.nome,
    description: payload.descricao || null,
    status: payload.status,
    eventImageUrl: payload.imagemEvento || null,
    startsAt: payload.dataInicio ? new Date(payload.dataInicio) : null,
    endsAt: payload.dataFim ? new Date(payload.dataFim) : null,
    isActive: payload.status === 'active',
    eventMode: payload.modalidade,
    postalCode: payload.cep || null,
    addressLine: payload.rua || null,
    addressNumber: payload.numero || null,
    district: payload.bairro || null,
    city: payload.cidade || null,
    state: payload.estado || null,
    addressJson,
    contactJson,
    onlineUrl: payload.linkEvento || null,
    registrationsEnabled: payload.permitirInscricoes,
    registrationStartsAt: payload.dataInicioInscricoes ? new Date(payload.dataInicioInscricoes) : null,
    registrationEndsAt: payload.dataFimInscricoes ? new Date(payload.dataFimInscricoes) : null,
    participantLimit: payload.limiteParticipantes ?? null,
    autoApproveRegistrations: payload.aprovacaoAutomatica,
    updatedById: actorUserId
  };
};

class EventService {
  async listEvents({ tenantId, query, requestId }) {
    const { items, total } = await eventRepository.findPaginatedByTenant({
      tenantId,
      page: query.page,
      limit: query.limit,
      search: query.search,
      orderBy: query.orderBy,
      order: query.order
    });

    const stats = await eventRepository.countStatsByEventIds(items.map((item) => item.id));

    return {
      items: items.map((item) => ({
        ...toEventDto(item),
        stats: stats.get(item.id) || { registrations: 0, checkins: 0 }
      })),
      meta: buildPaginationMeta({
        page: query.page,
        limit: query.limit,
        total,
        requestId
      })
    };
  }

  async createEvent({ tenantId, payload, actorUser, requestContext }) {
    const createdEvent = await eventRepository.create({
      tenantId,
      ...mapEventPayloadToPersistence(payload, actorUser?.id || null),
      createdById: actorUser?.id || null,
      updatedById: actorUser?.id || null
    });

    await auditService.log({
      action: 'EVENT_CREATED',
      entityName: 'event',
      entityPublicId: createdEvent.publicId,
      afterData: createdEvent,
      tenantId,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return toEventDto(createdEvent);
  }

  async duplicateEvent({ tenantId, publicId, actorUser, requestContext }) {
    const sourceEvent = await eventRepository.findByPublicIdAndTenantId(publicId, tenantId);

    if (!sourceEvent) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const result = await eventRepository.duplicateWithConfiguration({
      sourcePublicId: publicId,
      tenantId,
      name: `Cópia de ${sourceEvent.name}`,
      actorUserId: actorUser?.id || null
    });

    if (!result?.event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    await auditService.log({
      action: 'EVENT_DUPLICATED',
      entityName: 'event',
      entityPublicId: result.event.publicId,
      beforeData: {
        sourceEventId: sourceEvent.publicId,
        sourceEventName: sourceEvent.name
      },
      afterData: {
        duplicatedEvent: result.event,
        copied: result.copied
      },
      tenantId,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return {
      event: toEventDto(result.event),
      copied: result.copied,
      sourceEventId: sourceEvent.publicId
    };
  }

  async getEventByPublicId({ tenantId, publicId }) {
    const event = await eventRepository.findByPublicIdAndTenantId(publicId, tenantId);

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    return toEventDto(event);
  }

  async updateEvent({ tenantId, publicId, payload, actorUser, requestContext }) {
    const existingEvent = await eventRepository.findByPublicIdAndTenantId(publicId, tenantId);

    if (!existingEvent) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const updatedEvent = await eventRepository.updateById(
      existingEvent.id,
      mapEventPayloadToPersistence(payload, actorUser?.id || null)
    );

    await auditService.log({
      action: 'EVENT_UPDATED',
      entityName: 'event',
      entityPublicId: updatedEvent.publicId,
      beforeData: existingEvent,
      afterData: updatedEvent,
      tenantId,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return toEventDto(updatedEvent);
  }

  async cancelEvent({ tenantId, publicId, payload, actorUser, requestContext }) {
    const existingEvent = await eventRepository.findByPublicIdAndTenantId(publicId, tenantId);

    if (!existingEvent) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    const updatedEvent = await eventRepository.updateById(existingEvent.id, {
      status: 'cancelled',
      isActive: false,
      registrationsEnabled: false,
      cancelReason: payload.motivo,
      cancelInternalNote: payload.observacaoInterna || null,
      cancelledAt: new Date(),
      cancelledById: actorUser?.id || null,
      updatedById: actorUser?.id || null
    });

    await auditService.log({
      action: 'EVENT_CANCELLED',
      entityName: 'event',
      entityPublicId: updatedEvent.publicId,
      beforeData: existingEvent,
      afterData: updatedEvent,
      tenantId,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return toEventDto(updatedEvent);
  }

  async deleteEvent({ tenantId, publicId, actorUser, requestContext }) {
    const existingEvent = await eventRepository.findByPublicIdAndTenantId(publicId, tenantId);

    if (!existingEvent) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    if (existingEvent.status === 'cancelled') {
      await auditService.log({
        action: 'EVENT_DELETE_BLOCKED_CANCELLED',
        entityName: 'event',
        entityPublicId: existingEvent.publicId,
        beforeData: existingEvent,
        afterData: {
          reason: 'cancelled_events_must_remain_in_history'
        },
        tenantId,
        userId: actorUser?.id || null,
        sessionId: requestContext?.session?.internalId || null,
        requestContext
      });

      throw new ConflictError(
        'Eventos cancelados nao podem ser excluidos. Eles permanecem no historico para auditoria.',
        [],
        { code: 'EVENT_CANCELLED_DELETE_FORBIDDEN' }
      );
    }

    const hasRegistrations = await registrantRepository.existsByEventId(existingEvent.id);
    const hasCheckins = await checkinRepository.existsByEventId(existingEvent.id);

    if (hasRegistrations || hasCheckins) {
      await auditService.log({
        action: 'EVENT_DELETE_BLOCKED_RELATIONS',
        entityName: 'event',
        entityPublicId: existingEvent.publicId,
        beforeData: existingEvent,
        afterData: {
          hasRegistrations,
          hasCheckins,
          reason: 'operational_history_must_be_preserved'
        },
        tenantId,
        userId: actorUser?.id || null,
        sessionId: requestContext?.session?.internalId || null,
        requestContext
      });

      throw new ConflictError(
        'Este evento nao pode ser excluido porque possui inscricoes, check-ins ou historico operacional vinculado.',
        [],
        { code: 'EVENT_DELETE_FORBIDDEN_WITH_RELATIONS' }
      );
    }

    await eventRepository.deleteById(existingEvent.id);

    await auditService.log({
      action: 'EVENT_DELETED',
      entityName: 'event',
      entityPublicId: existingEvent.publicId,
      beforeData: existingEvent,
      afterData: {
        deleted: true,
        deletedAt: new Date().toISOString(),
        deletionMode: 'hard_delete'
      },
      tenantId,
      userId: actorUser?.id || null,
      sessionId: requestContext?.session?.internalId || null,
      requestContext
    });

    return {
      event: toEventDto(existingEvent),
      usedSoftDelete: false,
      hadRegistrations: false,
      hadCheckins: false
    };
  }

  async getPublicEventByPublicId({ tenantId, publicId }) {
    const event = await eventRepository.findPublicWithRelationsByPublicIdAndTenantId(
      publicId,
      tenantId
    );

    return event ? toPublicEventDto(event) : null;
  }
}

module.exports = new EventService();
