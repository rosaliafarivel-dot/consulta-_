const prisma = require('../../config/prisma-client');

async function listarModulos({ rolId } = {}) {
  const where = rolId
    ? { activo: true, moduloRoles: { some: { rolId: Number(rolId) } } }
    : { activo: true };

  const modulos = await prisma.modulo.findMany({
    where,
    orderBy: { orden: 'asc' },
    include: { moduloRoles: true },
  });

  return modulos.map(mapModulo);
}

async function listarMenusDeModulo(moduloId) {
  const menus = await prisma.itemMenu.findMany({
    where: { moduloId: Number(moduloId), activo: true },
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
