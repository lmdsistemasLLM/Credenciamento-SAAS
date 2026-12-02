function normalizeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function decodeMaybeJson(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return null;
  }

  try {
    return JSON.parse(rawValue);
  } catch {
    return null;
  }
}

function extractFromUrl(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return null;
  }

  try {
    const url = rawValue.startsWith('http')
      ? new URL(rawValue)
      : new URL(rawValue, 'https://totem.local');

    const pathSegments = url.pathname.split('/').filter(Boolean);
    const participantId = url.searchParams.get('participant')
      || url.searchParams.get('participantId')
      || url.searchParams.get('registrant')
      || url.searchParams.get('registrantId')
      || pathSegments[pathSegments.length - 1]
      || null;

    return {
      participantId,
      eventId: url.searchParams.get('event') || url.searchParams.get('eventId') || null,
      securityToken: url.searchParams.get('token') || url.searchParams.get('securityToken') || null
    };
  } catch {
    return null;
  }
}

function normalizePayload(rawPayload) {
  const source = decodeMaybeJson(rawPayload?.qrCode)
    || decodeMaybeJson(rawPayload?.value)
    || extractFromUrl(rawPayload?.qrCode)
    || extractFromUrl(rawPayload?.value)
    || normalizeObject(rawPayload)
    || {};

  return {
    type: source.type || rawPayload?.type || null,
    tenantId: source.tenantId || rawPayload?.tenantId || null,
    participantId: source.participantId || rawPayload?.participantId || null,
    eventId: source.eventId || rawPayload?.eventId || null,
    document: source.document || rawPayload?.document || null,
    securityToken: source.securityToken
      || source.token
      || rawPayload?.securityToken
      || rawPayload?.token
      || null
  };
}

function buildCheckinUrl({ publicBaseUrl = '', participantId, eventId, securityToken }) {
  const safeBase = String(publicBaseUrl || '').trim().replace(/\/$/, '');

  if (!safeBase) {
    return `/checkin/${participantId}?event=${eventId}&token=${securityToken}`;
  }

  return `${safeBase}/checkin/${participantId}?event=${eventId}&token=${securityToken}`;
}

module.exports = {
  normalizePayload,
  buildCheckinUrl
};
