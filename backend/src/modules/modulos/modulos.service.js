const prisma = require('../../config/prisma-client');

async function listarModulos({ rolId, usuarioId } = {}) {
  const modulos = await prisma.modulo.findMany({
    where: { activo: true },
    orderBy: { orden: 'asc' },
    include: { moduloRoles: true },
  });

  // Sin rolId se usa desde la matriz administrativa y se conserva el catálogo completo.
  if (rolId === undefined || rolId === null || rolId === '') return modulos.map(mapModulo);
  const excepciones = usuarioId
    ? await prisma.usuarioModulo.findMany({ where: { usuarioId: Number(usuarioId) }, select: { moduloId: true, permitido: true } })
    : [];
  const porModulo = new Map(excepciones.map((e) => [e.moduloId, e.permitido]));
  return modulos
    .filter((m) => {
      const permisoRol = m.moduloRoles.some((r) => r.rolId === Number(rolId));
      const permisoPersonal = porModulo.get(m.id);
      return permisoPersonal === undefined ? permisoRol : permisoPersonal;
    })
    .map(mapModulo);
}

/**
 * Opciones de menú de un módulo que puede ver `rolId`. Una opción sin filas en
 * `menu_rol` la ven todos los roles con acceso al módulo; con filas, sólo esos
 * roles. Sin `rolId` sólo se devuelven las opciones sin restricción.
 */
async function listarMenusDeModulo(moduloId, rolId, rolCodigo) {
  const visiblePara = [{ roles: { none: {} } }];
  if (rolId !== undefined && rolId !== null) visiblePara.push({ roles: { some: { rolId: Number(rolId) } } });
  const esMenuChofer = rolCodigo === 'chofer' && Number(moduloId) === 23;
  const menus = await prisma.itemMenu.findMany({
    where: {
      moduloId: Number(moduloId),
      activo: true,
      OR: visiblePara,
      ...(esMenuChofer ? { ruta: { in: ['/vehiculos/flota', '/vehiculos/rastreo'] } } : {}),
    },
    orderBy: { orden: 'asc' },
  });
  return menus.map(mapMenu);
}

function mapModulo(m) {
  return {
    mdl_id: m.id,
    mdl_nombre: m.nombre,
    mdl_descripcion: m.descripcion,
    mdl_icono: m.icono,
    mdl_ruta: m.ruta,
    mdl_orden: m.orden,
    mdl_color: m.color,
    mdl_grupo: m.grupo,
    mdl_roles: m.moduloRoles.map((mr) => mr.rolId),
    mdl_activo: m.activo,
  };
}

function mapMenu(m) {
  return {
    mns_id: m.id,
    mns_modulo_id: m.moduloId,
    mns_nombre: m.nombre,
    mns_icono: m.icono,
    mns_ruta: m.ruta,
    mns_padre_id: m.padreId,
    mns_orden: m.orden,
    mns_activo: m.activo,
    mns_grupo: m.grupo,
  };
}

module.exports = { listarModulos, listarMenusDeModulo };
