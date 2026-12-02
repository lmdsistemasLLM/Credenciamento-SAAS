const prisma = require('./prisma');

const REQUIRED_COLUMNS = [
  { tableName: 'eventos', columnName: 'event_image_url', dataType: 'text', isNullable: 'YES' },
  { tableName: 'eventos', columnName: 'address_json', dataType: 'jsonb', isNullable: 'YES' },
  { tableName: 'eventos', columnName: 'contact_json', dataType: 'jsonb', isNullable: 'YES' },
  { tableName: 'credenciados', columnName: 'normalized_json', dataType: 'jsonb', isNullable: 'YES' },
  { tableName: 'credenciados', columnName: 'document_type', dataType: 'text', isNullable: 'YES' },
  { tableName: 'tenant_settings', columnName: 'favicon_url', dataType: 'text', isNullable: 'YES' },
  { tableName: 'totem_settings', columnName: 'layout_json', dataType: 'jsonb', isNullable: 'NO' },
  { tableName: 'totem_settings', columnName: 'label_config_json', dataType: 'jsonb', isNullable: 'YES' },
  { tableName: 'totem_settings', columnName: 'printer_config_json', dataType: 'jsonb', isNullable: 'YES' }
];

const REQUIRED_TABLES_SQL = [...new Set(REQUIRED_COLUMNS.map((entry) => entry.tableName))]
  .map((tableName) => `'${tableName}'`)
  .join(', ');

async function getDatabaseSchemaHealth() {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT
      table_name,
      column_name,
      data_type,
      is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (${REQUIRED_TABLES_SQL})
  `);

  const indexedRows = new Map(
    rows.map((row) => [`${row.table_name}.${row.column_name}`, row])
  );

  const missingColumns = [];
  const incompatibleColumns = [];

  for (const requiredColumn of REQUIRED_COLUMNS) {
    const rowKey = `${requiredColumn.tableName}.${requiredColumn.columnName}`;
    const actualRow = indexedRows.get(rowKey);

    if (!actualRow) {
      missingColumns.push({
        tableName: requiredColumn.tableName,
        columnName: requiredColumn.columnName,
        expectedDataType: requiredColumn.dataType,
        expectedNullable: requiredColumn.isNullable
      });
      continue;
    }

    const normalizedActualType = String(actualRow.data_type || '').toLowerCase();
    const normalizedExpectedType = String(requiredColumn.dataType || '').toLowerCase();
    const normalizedActualNullable = String(actualRow.is_nullable || '').toUpperCase();
    const normalizedExpectedNullable = String(requiredColumn.isNullable || '').toUpperCase();

    if (
      normalizedActualType !== normalizedExpectedType
      || normalizedActualNullable !== normalizedExpectedNullable
    ) {
      incompatibleColumns.push({
        tableName: requiredColumn.tableName,
        columnName: requiredColumn.columnName,
        expectedDataType: requiredColumn.dataType,
        actualDataType: actualRow.data_type,
        expectedNullable: requiredColumn.isNullable,
        actualNullable: actualRow.is_nullable
      });
    }
  }

  return {
    status: missingColumns.length === 0 && incompatibleColumns.length === 0 ? 'ok' : 'outdated',
    checkedAt: new Date().toISOString(),
    requiredColumns: REQUIRED_COLUMNS.length,
    missingColumns,
    incompatibleColumns
  };
}

async function assertDatabaseSchemaIsReady() {
  const health = await getDatabaseSchemaHealth();

  if (health.status !== 'ok') {
    const error = new Error('Database schema is outdated.');
    error.code = 'DATABASE_SCHEMA_OUTDATED';
    error.details = health;
    throw error;
  }

  return health;
}

module.exports = {
  getDatabaseSchemaHealth,
  assertDatabaseSchemaIsReady
};
