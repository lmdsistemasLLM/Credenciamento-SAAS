const { toTenantDto } = require('./tenantDto');

const extractPermissionCodes = (user) => {
  return (user?.role?.permissions || []).map((item) => item.permission.code);
};

const toRoleDto = (role) => {
  if (!role) {
    return null;
  }

  return {
    id: role.publicId,
    name: role.name,
    slug: role.slug
  };
};

const toUserDto = (user) => {
  if (!user) {
    return null;
  }

  return {
    id: user.publicId,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    role: toRoleDto(user.role),
    permissions: extractPermissionCodes(user),
    tenant: toTenantDto(user.tenant)
  };
};

const toSessionDto = (session, currentSessionPublicId = null) => {
  if (!session) {
    return null;
  }

  return {
    id: session.publicId,
    tenantId: session.tenant?.publicId || null,
    device: session.device,
    browser: session.browser,
    operatingSystem: session.operatingSystem,
    ip: session.ip,
    userAgent: session.userAgent,
    createdAt: session.createdAt,
    lastActivity: session.lastActivity,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
    isCurrent: session.publicId === currentSessionPublicId
  };
};

const toAuthResultDto = ({
  accessToken,
  refreshToken,
  user,
  tenant,
  session
}) => {
  return {
    accessToken,
    refreshToken,
    user: toUserDto(user),
    tenant: toTenantDto(tenant),
    session: toSessionDto(session, session?.publicId)
  };
};

module.exports = {
  extractPermissionCodes,
  toUserDto,
  toSessionDto,
  toAuthResultDto
};
