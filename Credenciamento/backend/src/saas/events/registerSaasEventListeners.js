const { domainEvents } = require('../../shared/events/domainEvents');
const auditService = require('../services/auditService');

let listenersRegistered = false;

const resolveTenantId = ({ tenant, session, user }) => {
  return tenant?.internalId || tenant?.id || session?.tenantId || user?.tenantId || null;
};

const registerSaasEventListeners = () => {
  if (listenersRegistered) {
    return;
  }

  listenersRegistered = true;

  domainEvents.on('auth.logged_in', async ({ user, tenant, session, requestContext }) => {
    await auditService.log({
      action: 'AUTH_LOGIN',
      entityName: 'auth',
      entityPublicId: session?.publicId || null,
      afterData: {
        userId: user?.publicId || null,
        tenantId: tenant?.publicId || null,
        sessionId: session?.publicId || null
      },
      tenantId: resolveTenantId({ tenant, session, user }),
      userId: user?.id || null,
      sessionId: session?.id || null,
      requestContext
    });
  });

  domainEvents.on('auth.refreshed', async ({ user, tenant, session, requestContext }) => {
    await auditService.log({
      action: 'AUTH_REFRESH',
      entityName: 'auth',
      entityPublicId: session?.publicId || null,
      afterData: {
        userId: user?.publicId || null,
        tenantId: tenant?.publicId || null,
        sessionId: session?.publicId || null
      },
      tenantId: resolveTenantId({ tenant, session, user }),
      userId: user?.id || null,
      sessionId: session?.id || null,
      requestContext
    });
  });

  domainEvents.on('auth.logged_out', async ({ user, tenant, session, requestContext }) => {
    await auditService.log({
      action: 'AUTH_LOGOUT',
      entityName: 'auth',
      entityPublicId: session?.publicId || null,
      afterData: {
        userId: user?.publicId || null,
        tenantId: tenant?.publicId || null,
        sessionId: session?.publicId || null
      },
      tenantId: resolveTenantId({ tenant, session, user }),
      userId: user?.id || null,
      sessionId: session?.id || null,
      requestContext
    });
  });

  domainEvents.on('auth.session_revoked', async ({ user, tenant, session, requestContext }) => {
    await auditService.log({
      action: 'AUTH_SESSION_REVOKED',
      entityName: 'user_session',
      entityPublicId: session?.publicId || null,
      afterData: {
        userId: user?.publicId || null,
        tenantId: tenant?.publicId || null,
        sessionId: session?.publicId || null
      },
      tenantId: resolveTenantId({ tenant, session, user }),
      userId: user?.id || null,
      sessionId: session?.id || null,
      requestContext
    });
  });
};

module.exports = registerSaasEventListeners;
