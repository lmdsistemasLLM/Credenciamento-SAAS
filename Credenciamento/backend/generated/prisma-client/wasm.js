
Object.defineProperty(exports, "__esModule", { value: true });

const {
  Decimal,
  objectEnumValues,
  makeStrictEnum,
  Public,
  getRuntime,
  skip
} = require('./runtime/index-browser.js')


const Prisma = {}

exports.Prisma = Prisma
exports.$Enums = {}

/**
 * Prisma Client JS version: 5.22.0
 * Query Engine version: 605197351a3c8bdd595af2d2a9bc3025bca48ea2
 */
Prisma.prismaVersion = {
  client: "5.22.0",
  engine: "605197351a3c8bdd595af2d2a9bc3025bca48ea2"
}

Prisma.PrismaClientKnownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientKnownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)};
Prisma.PrismaClientUnknownRequestError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientUnknownRequestError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientRustPanicError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientRustPanicError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientInitializationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientInitializationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.PrismaClientValidationError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`PrismaClientValidationError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.NotFoundError = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`NotFoundError is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.Decimal = Decimal

/**
 * Re-export of sql-template-tag
 */
Prisma.sql = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`sqltag is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.empty = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`empty is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.join = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`join is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.raw = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`raw is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.validator = Public.validator

/**
* Extensions
*/
Prisma.getExtensionContext = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.getExtensionContext is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}
Prisma.defineExtension = () => {
  const runtimeName = getRuntime().prettyName;
  throw new Error(`Extensions.defineExtension is unable to run in this browser environment, or has been bundled for the browser (running in ${runtimeName}).
In case this error is unexpected for you, please report it in https://pris.ly/prisma-prisma-bug-report`,
)}

/**
 * Shorthand utilities for JSON filtering
 */
Prisma.DbNull = objectEnumValues.instances.DbNull
Prisma.JsonNull = objectEnumValues.instances.JsonNull
Prisma.AnyNull = objectEnumValues.instances.AnyNull

Prisma.NullTypes = {
  DbNull: objectEnumValues.classes.DbNull,
  JsonNull: objectEnumValues.classes.JsonNull,
  AnyNull: objectEnumValues.classes.AnyNull
}



/**
 * Enums
 */

exports.Prisma.TransactionIsolationLevel = makeStrictEnum({
  ReadUncommitted: 'ReadUncommitted',
  ReadCommitted: 'ReadCommitted',
  RepeatableRead: 'RepeatableRead',
  Serializable: 'Serializable'
});

exports.Prisma.TenantScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  slug: 'slug',
  customDomain: 'customDomain',
  subdomain: 'subdomain',
  name: 'name',
  isActive: 'isActive',
  planCode: 'planCode',
  planStatus: 'planStatus',
  planExpiresAt: 'planExpiresAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.TenantSettingScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  brandingSettings: 'brandingSettings',
  logoUrl: 'logoUrl',
  faviconUrl: 'faviconUrl',
  footerText: 'footerText',
  showWhiteLabel: 'showWhiteLabel',
  senderEmail: 'senderEmail',
  whatsapp: 'whatsapp',
  socialLinks: 'socialLinks',
  timezone: 'timezone',
  locale: 'locale',
  currency: 'currency',
  dateFormat: 'dateFormat',
  timeFormat: 'timeFormat',
  nameFormat: 'nameFormat',
  theme: 'theme',
  customSettings: 'customSettings',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.RoleScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  name: 'name',
  slug: 'slug',
  description: 'description',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.PermissionScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  name: 'name',
  code: 'code',
  description: 'description',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.RolePermissionScalarFieldEnum = {
  id: 'id',
  roleId: 'roleId',
  permissionId: 'permissionId',
  createdAt: 'createdAt'
};

exports.Prisma.UserScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  roleId: 'roleId',
  name: 'name',
  email: 'email',
  passwordHash: 'passwordHash',
  isActive: 'isActive',
  lastLoginAt: 'lastLoginAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.UserSessionScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  userId: 'userId',
  refreshTokenHash: 'refreshTokenHash',
  device: 'device',
  browser: 'browser',
  operatingSystem: 'operatingSystem',
  ip: 'ip',
  userAgent: 'userAgent',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById',
  lastActivity: 'lastActivity',
  expiresAt: 'expiresAt',
  revokedAt: 'revokedAt'
};

exports.Prisma.EventScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  name: 'name',
  description: 'description',
  status: 'status',
  startsAt: 'startsAt',
  endsAt: 'endsAt',
  isActive: 'isActive',
  eventMode: 'eventMode',
  postalCode: 'postalCode',
  addressLine: 'addressLine',
  addressNumber: 'addressNumber',
  district: 'district',
  city: 'city',
  state: 'state',
  addressJson: 'addressJson',
  contactJson: 'contactJson',
  eventImageUrl: 'eventImageUrl',
  onlineUrl: 'onlineUrl',
  registrationsEnabled: 'registrationsEnabled',
  registrationStartsAt: 'registrationStartsAt',
  registrationEndsAt: 'registrationEndsAt',
  participantLimit: 'participantLimit',
  autoApproveRegistrations: 'autoApproveRegistrations',
  cancelReason: 'cancelReason',
  cancelInternalNote: 'cancelInternalNote',
  cancelledAt: 'cancelledAt',
  cancelledById: 'cancelledById',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.EventLayoutScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  eventId: 'eventId',
  tenantId: 'tenantId',
  configuration: 'configuration',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.TotemSettingScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  eventId: 'eventId',
  layoutJson: 'layoutJson',
  useLabelPrint: 'useLabelPrint',
  labelConfigJson: 'labelConfigJson',
  printerConfigJson: 'printerConfigJson',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.FormScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  eventId: 'eventId',
  name: 'name',
  structureJson: 'structureJson',
  isActive: 'isActive',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.RegistrantScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  checkinToken: 'checkinToken',
  tenantId: 'tenantId',
  eventId: 'eventId',
  formId: 'formId',
  dataJson: 'dataJson',
  normalizedJson: 'normalizedJson',
  document: 'document',
  documentType: 'documentType',
  cpf: 'cpf',
  cnpj: 'cnpj',
  phone: 'phone',
  email: 'email',
  name: 'name',
  company: 'company',
  city: 'city',
  state: 'state',
  status: 'status',
  source: 'source',
  registeredAt: 'registeredAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.ImportJobScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  eventId: 'eventId',
  userId: 'userId',
  fileName: 'fileName',
  fileSize: 'fileSize',
  totalRows: 'totalRows',
  validRows: 'validRows',
  invalidRows: 'invalidRows',
  duplicateRows: 'duplicateRows',
  importedRows: 'importedRows',
  updatedRows: 'updatedRows',
  skippedRows: 'skippedRows',
  status: 'status',
  duplicatePolicy: 'duplicatePolicy',
  errorReportJson: 'errorReportJson',
  createdAt: 'createdAt',
  startedAt: 'startedAt',
  completedAt: 'completedAt'
};

exports.Prisma.ImportJobRowScalarFieldEnum = {
  id: 'id',
  importJobId: 'importJobId',
  rowNumber: 'rowNumber',
  status: 'status',
  normalizedJson: 'normalizedJson',
  errorsJson: 'errorsJson',
  duplicateOfId: 'duplicateOfId',
  registrantId: 'registrantId',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.CheckinScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  eventId: 'eventId',
  registrantId: 'registrantId',
  userId: 'userId',
  device: 'device',
  source: 'source',
  printedLabel: 'printedLabel',
  checkedInAt: 'checkedInAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  deletedAt: 'deletedAt',
  createdById: 'createdById',
  updatedById: 'updatedById',
  deletedById: 'deletedById'
};

exports.Prisma.AuditLogScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  tenantId: 'tenantId',
  userId: 'userId',
  sessionId: 'sessionId',
  action: 'action',
  entityName: 'entityName',
  entityPublicId: 'entityPublicId',
  beforeData: 'beforeData',
  afterData: 'afterData',
  requestId: 'requestId',
  endpoint: 'endpoint',
  httpMethod: 'httpMethod',
  statusCode: 'statusCode',
  durationMs: 'durationMs',
  ip: 'ip',
  userAgent: 'userAgent',
  browser: 'browser',
  operatingSystem: 'operatingSystem',
  createdAt: 'createdAt'
};

exports.Prisma.LicenseConfigScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  licenseApiUrl: 'licenseApiUrl',
  licenseKey: 'licenseKey',
  licenseCnpj: 'licenseCnpj',
  licenseProjectSlug: 'licenseProjectSlug',
  licenseCacheEncryptionKey: 'licenseCacheEncryptionKey',
  licenseOfflineMaxHours: 'licenseOfflineMaxHours',
  environment: 'environment',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.LicenseDataScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  licenseKey: 'licenseKey',
  status: 'status',
  token: 'token',
  expiresAt: 'expiresAt',
  effectiveBlockAt: 'effectiveBlockAt',
  graceDays: 'graceDays',
  lastOnlineValidation: 'lastOnlineValidation',
  lastKnownStatus: 'lastKnownStatus',
  offlineUntil: 'offlineUntil',
  lastLocalCheckAt: 'lastLocalCheckAt',
  clockTamperedAt: 'clockTamperedAt',
  rawResponse: 'rawResponse',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
};

exports.Prisma.LicenseLogScalarFieldEnum = {
  id: 'id',
  publicId: 'publicId',
  eventType: 'eventType',
  status: 'status',
  source: 'source',
  message: 'message',
  details: 'details',
  requestId: 'requestId',
  createdAt: 'createdAt'
};

exports.Prisma.SortOrder = {
  asc: 'asc',
  desc: 'desc'
};

exports.Prisma.NullableJsonNullValueInput = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull
};

exports.Prisma.JsonNullValueInput = {
  JsonNull: Prisma.JsonNull
};

exports.Prisma.QueryMode = {
  default: 'default',
  insensitive: 'insensitive'
};

exports.Prisma.NullsOrder = {
  first: 'first',
  last: 'last'
};

exports.Prisma.JsonNullValueFilter = {
  DbNull: Prisma.DbNull,
  JsonNull: Prisma.JsonNull,
  AnyNull: Prisma.AnyNull
};


exports.Prisma.ModelName = {
  Tenant: 'Tenant',
  TenantSetting: 'TenantSetting',
  Role: 'Role',
  Permission: 'Permission',
  RolePermission: 'RolePermission',
  User: 'User',
  UserSession: 'UserSession',
  Event: 'Event',
  EventLayout: 'EventLayout',
  TotemSetting: 'TotemSetting',
  Form: 'Form',
  Registrant: 'Registrant',
  ImportJob: 'ImportJob',
  ImportJobRow: 'ImportJobRow',
  Checkin: 'Checkin',
  AuditLog: 'AuditLog',
  LicenseConfig: 'LicenseConfig',
  LicenseData: 'LicenseData',
  LicenseLog: 'LicenseLog'
};

/**
 * This is a stub Prisma Client that will error at runtime if called.
 */
class PrismaClient {
  constructor() {
    return new Proxy(this, {
      get(target, prop) {
        let message
        const runtime = getRuntime()
        if (runtime.isEdge) {
          message = `PrismaClient is not configured to run in ${runtime.prettyName}. In order to run Prisma Client on edge runtime, either:
- Use Prisma Accelerate: https://pris.ly/d/accelerate
- Use Driver Adapters: https://pris.ly/d/driver-adapters
`;
        } else {
          message = 'PrismaClient is unable to run in this browser environment, or has been bundled for the browser (running in `' + runtime.prettyName + '`).'
        }
        
        message += `
If this is unexpected, please open an issue: https://pris.ly/prisma-prisma-bug-report`

        throw new Error(message)
      }
    })
  }
}

exports.PrismaClient = PrismaClient

Object.assign(exports, Prisma)
