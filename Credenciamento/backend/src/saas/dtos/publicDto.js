const { toTenantDto } = require('./tenantDto');
const { toPublicEventDto } = require('./eventDto');

const toPublicInitDto = ({ tenant, events }) => {
  const tenantDto = toTenantDto(tenant);
  const companyContact = [
    tenantDto?.settings?.whatsapp,
    tenantDto?.settings?.senderEmail
  ].filter(Boolean).join(' | ') || null;

  return {
    tenant: tenantDto,
    company: {
      name: tenantDto?.name || null,
      contact: companyContact,
      whatsapp: tenantDto?.settings?.whatsapp || null,
      email: tenantDto?.settings?.senderEmail || null
    },
    events: events.map(toPublicEventDto)
  };
};

module.exports = {
  toPublicInitDto
};
