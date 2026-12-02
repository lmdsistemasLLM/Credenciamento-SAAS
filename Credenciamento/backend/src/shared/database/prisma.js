const { PrismaClient } = require('../../../generated/prisma-client');

const globalForPrisma = global;

const prisma = globalForPrisma.__credenciamentoPrisma || new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__credenciamentoPrisma = prisma;
}

module.exports = prisma;
