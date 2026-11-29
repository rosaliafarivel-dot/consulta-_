const prisma = require('../../config/prisma-client');

/**
 * Registra acciones propias de Recursos Humanos sin incluir credenciales ni
 * archivos binarios. La bitácora transversal sigue activa en app.js; ésta
 * conserva además la entidad y el antes/después necesarios para RRHH.
 */
async function registrarAuditoria({ usuarioId, accion, entidad, entidadId = null, detalle = null, antes = null, despues = null, ip = null }) {
  const jsonSeguro = (valor) => valor == null ? null : JSON.parse(JSON.stringify(valor));
  return prisma.rrhhAuditoria.create({
    data: { usuarioId: usuarioId ? Number(usuarioId) : null, accion, entidad, entidadId: entidadId ? Number(entidadId) : null, detalle, antes: jsonSeguro(antes), despues: jsonSeguro(despues), ip },
  });
}

module.exports = { registrarAuditoria };
