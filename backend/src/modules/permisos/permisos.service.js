const prisma = require('../../config/prisma-client');

async function alternarPermiso({ moduloId, rolId }) {
  const existente = await prisma.moduloRol.findUnique({
    where: { moduloId_rolId: { moduloId: Number(moduloId), rolId: Number(rolId) } },
  });

  if (existente) {
    await prisma.moduloRol.delete({
      where: { moduloId_rolId: { moduloId: Number(moduloId), rolId: Number(rolId) } },
    });
    return { asignado: false };
  }

  await prisma.moduloRol.create({
    data: { moduloId: Number(moduloId), rolId: Number(rolId) },
  });
  return { asignado: true };
}

module.exports = { alternarPermiso };
