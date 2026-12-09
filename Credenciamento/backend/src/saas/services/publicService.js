const { BusinessRuleError, NotFoundError } = require('../../shared/errors');
const eventRepository = require('../repositories/eventRepository');
const formRepository = require('../repositories/formRepository');
const registrantRepository = require('../repositories/registrantRepository');
const { toPublicInitDto } = require('../dtos/publicDto');
const { buildCheckinUrl } = require('../totem/qrPayload');
const { resolvePublicBaseUrl } = require('../../shared/http/urlResolver');
const {
  buildRegistrantStorage,
  buildCheckinQrPayload,
  normalizeDigits,
  normalizeDocumentKey
} = require('../utils/registrantData');

const buildRegistrationBlockedError = (message, code) => {
  return new BusinessRuleError(
    message,
    [],
    { code }
  );
};

function normalizeDocument(value) {
  const digits = normalizeDocumentKey(value);

  if (digits.length === 11 || digits.length === 14) {
    return digits;
  }

  return '';
}

function normalizePhone(value) {
  return normalizeDigits(value);
}

function getRegistrationCheckinQrValue({
  document,
  cpf,
  cnpj,
  phone,
  token,
  participantId
}) {
  const normalizedDocument = normalizeDocument(document || cpf || cnpj);

  if (normalizedDocument) {
    return normalizedDocument;
  }

  const normalizedPhone = normalizePhone(phone);

  if (normalizedPhone) {
    return normalizedPhone;
  }

  return String(token || participantId || '').trim();
}

class PublicService {
  async getPublicInit({ tenant, requestedEventId = null }) {
    const events = await eventRepository.findPublicActiveByTenantId(tenant.id);
    const requestedEvent = requestedEventId
      ? await eventRepository.findPublicWithRelationsByPublicIdAndTenantId(requestedEventId, tenant.id)
      : null;

    if (requestedEventId && !requestedEvent) {
      throw new NotFoundError(
        'O evento solicitado nao esta mais disponivel para credenciamento.',
        [],
        { code: 'PUBLIC_EVENT_NOT_FOUND' }
      );
    }

    const mergedEvents = requestedEvent && !events.some((event) => event.publicId === requestedEvent.publicId)
      ? [...events, requestedEvent]
      : events;

    return toPublicInitDto({
      tenant,
      events: mergedEvents
    });
  }

  async register({ tenantId, payload, tenant = null, request = null }) {
    const event = await eventRepository.findByPublicIdAndTenantId(
      payload.eventId,
      tenantId
    );

    if (!event) {
      throw new NotFoundError(
        'Evento nao encontrado para este tenant.',
        [],
        { code: 'EVENT_NOT_FOUND' }
      );
    }

    if (event.status === 'cancelled') {
      throw buildRegistrationBlockedError(
        'Este evento foi cancelado pelo organizador.',
        'EVENT_CANCELLED'
      );
    }

    if (!event.isActive || event.status !== 'active') {
      throw buildRegistrationBlockedError(
        'Este evento nao esta disponivel para inscricoes no momento.',
        'EVENT_REGISTRATION_UNAVAILABLE'
      );
    }

    if (!event.registrationsEnabled) {
      throw buildRegistrationBlockedError(
        'As inscricoes para este evento estao fechadas no momento.',
        'EVENT_REGISTRATION_DISABLED'
      );
    }

    const now = new Date();

    if (event.registrationStartsAt && now < event.registrationStartsAt) {
      throw buildRegistrationBlockedError(
        'As inscricoes para este evento ainda nao foram abertas.',
        'EVENT_REGISTRATION_NOT_STARTED'
      );
    }

    if (event.registrationEndsAt && now > event.registrationEndsAt) {
      throw buildRegistrationBlockedError(
        'O periodo de inscricoes deste evento foi encerrado.',
        'EVENT_REGISTRATION_ENDED'
      );
    }

    if (event.participantLimit) {
      const totalRegistrations = await registrantRepository.countActiveByEventId(event.id);

      if (totalRegistrations >= event.participantLimit) {
        throw buildRegistrationBlockedError(
          'O limite de participantes deste evento ja foi atingido.',
          'EVENT_PARTICIPANT_LIMIT_REACHED'
        );
      }
    }

    const form = await formRepository.findByPublicIdAndTenantId(
      payload.formId,
      tenantId
    );

    if (!form || form.eventId !== event.id) {
      throw new NotFoundError(
        'Formulario nao encontrado para este evento.',
        [],
        { code: 'FORM_NOT_FOUND' }
      );
    }

    const registrantSnapshot = buildRegistrantStorage({
      rawData: payload.data,
      form
    });
    const registrant = await registrantRepository.create({
      tenantId,
      eventId: event.id,
      formId: form.id,
      dataJson: registrantSnapshot.dataJson,
      normalizedJson: registrantSnapshot.normalizedJson,
      document: registrantSnapshot.document,
      documentType: registrantSnapshot.documentType,
      cpf: registrantSnapshot.cpf,
      cnpj: registrantSnapshot.cnpj,
      phone: registrantSnapshot.phone,
      email: registrantSnapshot.email,
      name: registrantSnapshot.participantName,
      company: registrantSnapshot.company,
      city: registrantSnapshot.city,
      state: registrantSnapshot.state,
      status: event.autoApproveRegistrations ? 'approved' : 'pending'
    });
    const qrPayload = buildCheckinQrPayload({
      tenantPublicId: tenant?.publicId || null,
      eventPublicId: event.publicId,
      document: registrantSnapshot.document || null,
      token: registrant.checkinToken,
      participantPublicId: registrant.publicId
    });
    const registrationCheckinQrValue = getRegistrationCheckinQrValue({
      document: registrantSnapshot.document,
      cpf: registrantSnapshot.cpf,
      cnpj: registrantSnapshot.cnpj,
      phone: registrantSnapshot.phone,
      token: registrant.checkinToken,
      participantId: registrant.publicId
    });
    const documentMissingWarning = registrantSnapshot.document
      ? ''
      : registrantSnapshot.phone
        ? 'CPF/CNPJ nao foi identificado neste formulario. O QR Code foi gerado com o telefone informado no cadastro.'
        : 'CPF/CNPJ e telefone nao foram identificados neste formulario. O QR Code sera validado apenas pelo codigo seguro do credenciamento.';

    return {
      id: registrant.publicId,
      registrantId: registrant.publicId,
      participantId: registrant.publicId,
      eventId: event.publicId,
      tenantId: tenant?.publicId || null,
      eventName: event.name,
      participantName: registrantSnapshot.participantName || 'Participante',
      document: registrantSnapshot.document || null,
      documentType: registrantSnapshot.documentType || null,
      phone: registrantSnapshot.phone || null,
      documentMissingWarning,
      registrationCheckinQrValue,
      checkinToken: registrant.checkinToken,
      token: registrant.checkinToken,
      secureCode: registrant.checkinToken,
      qrPayload,
      checkin: {
        participantId: registrant.publicId,
        eventId: event.publicId,
        securityToken: registrant.checkinToken,
        url: buildCheckinUrl({
          publicBaseUrl: resolvePublicBaseUrl(request),
          participantId: registrant.publicId,
          eventId: event.publicId,
          securityToken: registrant.checkinToken
        })
      }
    };
  }
}

module.exports = new PublicService();
