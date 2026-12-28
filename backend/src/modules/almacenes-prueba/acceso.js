const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');
const { listarModulos } = require('../modulos/modulos.service');

const RUTA_MODULO = '/almacenes-prueba';

const FUNCIONES = {
  solicitante: 'Área Solicitante',
  jefe_medico: 'Jefatura Médica',
  almacen: 'Almacenes',
  administrador_solicitudes: 'Administración Aprobadora',
  jefe: 'Jefatura Aprobadora',
  nacional: 'Oficina Nacional (disposiciones)',
  consulta: 'Solo consulta',
  todas: 'Todas las funciones (prueba)',
};

/**
 * «Todas» sirve para probar el módulo con una sola persona: atiende cualquier etapa, incluso de sus propios pedidos,
 * así que con ella no hay separación entre quien pide, aprueba y entrega.
 */
const tieneFuncion = (propia, pedida) => propia === 'todas' || (Boolean(pedida) && propia === pedida);

/** Qué puede hacer cada función. El administrador de INTEGRA puede todo, pero para firmar una etapa también necesita su función. */
function permisosDe(esAdmin, funcion, puedeImportar) {
  const admin = esAdmin || funcion === 'todas';
  return {
    admin,
    funcion,
    solicitar: tieneFuncion(funcion, 'solicitante'),
    verInventario: admin || ['almacen', 'consulta'].includes(funcion),
    operar: admin || funcion === 'almacen',
    verSolicitudes: admin || ['solicitante', 'jefe_medico', 'almacen', 'administrador_solicitudes', 'jefe'].includes(funcion),
    verVencidos: admin || ['nacional', 'almacen'].includes(funcion),
    disponer: admin || funcion === 'nacional',
    cumplir: admin || funcion === 'almacen',
    importar: admin || puedeImportar,
  };
}

const PERMISO_MENU = {
  inicio: 'verInventario', productos: 'verInventario', lotes: 'verInventario', movimientos: 'verInventario', kardex: 'verInventario',
  reportes: 'verInventario', gestiones: 'verInventario', solicitudes: 'verSolicitudes', vencidos: 'verVencidos', auditoria: 'admin',
  importar: 'importar', funciones: 'admin',
};

/** Del menú lateral de este módulo deja solo lo que usa la función de la persona. Los menús de otros módulos pasan igual. */
async function filtrarMenus(menus, usuario) {
  if (usuario?.rolCodigo === 'admin' || !menus.some((m) => m.mns_ruta.startsWith(`${RUTA_MODULO}/`))) return menus;
  const asignada = await prisma.alpFuncion.findFirst({ where: { usuarioId: Number(usuario?.id) } });
  const permisos = permisosDe(false, asignada?.funcion ?? null, asignada?.puedeImportar ?? false);
  return menus.filter((m) => permisos[PERMISO_MENU[m.mns_ruta.slice(RUTA_MODULO.length + 1)]]);
}

/** Comprueba el acceso al módulo y carga la función de la persona en la sede de la sesión. */
const cargarAcceso = asyncHandler(async (req, _res, next) => {
  if (esSesionPrincipal(req) && !req.sedeOperacionId) {
    throw new ApiError(400, 'principal_seleccione_sede', 'Seleccione la sucursal del almacén en la barra de Servidor principal.');
  }
  const { id, rolId, rolCodigo } = req.usuario;
  const modulos = rolId ? await listarModulos({ rolId, usuarioId: id }) : [];
  if (!modulos.some((m) => m.mdl_ruta === RUTA_MODULO)) {
    throw new ApiError(403, 'no_autorizado', 'No tiene acceso a Almacenes Prueba.');
  }
  const [cuenta, asignada] = await Promise.all([
    prisma.usuario.findUnique({ where: { id: Number(id) }, select: { nombre: true, apellido: true, usuario: true } }),
    prisma.alpFuncion.findFirst({ where: { usuarioId: Number(id) } }),
  ]);
  if (!cuenta) throw new ApiError(401, 'no_autenticado', 'La cuenta ya no existe.');
  const nombre = `${cuenta.nombre} ${cuenta.apellido}`.trim() || cuenta.usuario;
  req.alp = {
    usuario: { id: Number(id), nombre },
    ...permisosDe(rolCodigo === 'admin', asignada?.funcion ?? null, asignada?.puedeImportar ?? false),
  };
  next();
});

const exigir = (permiso, mensaje = 'Su función no permite esta acción en Almacenes Prueba.') => (req, _res, next) =>
  next(req.alp?.[permiso] ? undefined : new ApiError(403, 'no_autorizado', mensaje));

module.exports = { FUNCIONES, RUTA_MODULO, permisosDe, tieneFuncion, filtrarMenus, cargarAcceso, exigir };
