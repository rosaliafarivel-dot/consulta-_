const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const { crearMiddlewareSede } = require('../middleware/sede-afiliacion');
prisma.$use(crearMiddlewareSede(prisma));

module.exports = prisma;
