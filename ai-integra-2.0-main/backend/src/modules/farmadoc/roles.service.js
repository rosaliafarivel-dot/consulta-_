const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { MODULOS, ACCIONES, permisosDeRol } = require('./farmadoc.permisos');

/** Roles activos de Integra con su matriz de permisos de Farmadoc (el rol admin siempre tiene todo). */
async function listar() {
  const roles = await prisma.rol.findMany({ where: { estado: 'activo' }, orderBy: { id: 'asc' } });
  return Promise.all(roles.map(async (r) => ({
    rls_id: r.id,
    rls_nombre: r.nombre,
    rls_codigo: r.codigo,
    solo_lectura: r.codigo === 'admin',
    permisos: await permisosDeRol(r.id, r.codigo),
  })));
}

/**
 * Reemplaza la matriz de permisos de un rol. Sólo se aceptan módulos y acciones conocidos y
 * valores booleanos. El rol admin no se edita (evita que alguien se quite el acceso total).
 */
async function guardar(rolIdRaw, body = {}) {
  const rolId = Number(rolIdRaw);
  if (!Number.isInteger(rolId) || rolId <= 0) throw new ApiError(400, 'datos_invalidos', 'Rol inválido.');
  const rol = await prisma.rol.findUnique({ where: { id: rolId } });
  if (!rol) throw new ApiError(404, 'no_encontrado', 'El rol no existe.');
  if (rol.codigo === 'admin') throw new ApiError(403, 'rol_protegido', 'El rol Administrador siempre tiene acceso total y no se puede modificar.');

  const entrada = body.permisos;
  if (!entrada || typeof entrada !== 'object') throw new ApiError(400, 'datos_invalidos', 'Falta la matriz de permisos.');

  const filas = MODULOS.map((modulo) => {
    const fila = { ver: false, crear: false, editar: false, eliminar: false };
    for (const accion of ACCIONES) {
      const valor = entrada[modulo]?.[accion];
      if (valor !== undefined && typeof valor !== 'boolean') {
        throw new ApiError(400, 'datos_invalidos', `Permiso inválido: ${modulo}.${accion} debe ser true o false.`);
      }
      fila[accion] = valor === true;
    }
    return { modulo, ...fila };
  });

  await prisma.$transaction(filas.map((f) => prisma.farmadocPermiso.upsert({
    where: { rolId_modulo: { rolId, modulo: f.modulo } },
    update: { ver: f.ver, crear: f.crear, editar: f.editar, eliminar: f.eliminar },
    create: { rolId, ...f },
  })));
  return { rls_id: rolId, permisos: await permisosDeRol(rolId, rol.codigo) };
}

module.exports = { listar, guardar };
