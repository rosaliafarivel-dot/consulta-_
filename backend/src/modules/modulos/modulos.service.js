const prisma = require('../../config/prisma-client');

async function listarModulos({ rolId, usuarioId } = {}) {
  const modulos = await prisma.modulo.findMany({
    where: { activo: true },
    orderBy: { orden: 'asc' },
    include: { moduloRoles: true },
  });

  // Fichaje sigue a Afiliación sin renumerar el catálogo de las sedes.
  const catalogo = modulos.map(mapModulo).sort((a, b) => a.mdl_orden - b.mdl_orden);

  // Sin rolId se usa desde la matriz administrativa y se conserva el catálogo completo.
  if (rolId === undefined || rolId === null || rolId === '') return catalogo;
  const excepciones = usuarioId
    ? await prisma.usuarioModulo.findMany({ where: { usuarioId: Number(usuarioId) }, select: { moduloId: true, permitido: true } })
    : [];
  const porModulo = new Map(excepciones.map((e) => [e.moduloId, e.permitido]));
  return catalogo.filter(m => porModulo.get(m.mdl_id) ?? m.mdl_roles.includes(Number(rolId)));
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
  let orden = m.orden;
  if (m.ruta === '/vigencia-derechos') orden = 1.25;
  else if (m.ruta === '/medicina-trabajo') orden = 1.26; // justo debajo de Vigencia de Derechos
  else if (m.ruta === '/cotizaciones') orden = 1.2;
  else if (m.ruta === '/reserva-fichas') orden = 1.3;
  else if (m.ruta === '/fichaje') orden = 1.5;
  else if (m.ruta === '/almacenes-prueba') orden = m.orden + 0.5; // justo debajo de Almacenes

  return {
    mdl_id: m.id,
    mdl_nombre: m.nombre,
    mdl_descripcion: m.descripcion,
    mdl_icono: m.icono,
    mdl_ruta: m.ruta,
    mdl_orden: orden,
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
