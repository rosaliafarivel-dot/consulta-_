const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');
const { listarModulos } = require('../modulos/modulos.service');

const RUTA_MODULO = '/medicina-trabajo';

const FUNCIONES = {
  programador: 'Programación',
  medico: 'Médico',
  enfermeria: 'Enfermería',
  laboratorio: 'Laboratorio',
  radiologia: 'Radiología',
  consulta: 'Solo consulta',
  todas: 'Todas las funciones (prueba)',
};

/** Qué puede hacer cada función. `clinico` abre certificados y diagnósticos. */
const PERMISOS = ['ver', 'programar', 'fichas', 'signos', 'revisar', 'clinico', 'recepcion', 'laboratorio', 'radiologia', 'reportes'];
const POR_FUNCION = {
  programador: ['ver', 'programar', 'fichas', 'clinico', 'recepcion', 'reportes'],
  medico: ['ver', 'revisar', 'clinico', 'reportes'],
  enfermeria: ['ver', 'fichas', 'signos', 'recepcion'],
  laboratorio: ['ver', 'laboratorio'],
  radiologia: ['ver', 'radiologia'],
  consulta: ['ver', 'clinico', 'reportes'],
};

function permisosDe(esAdmin, funcion) {
  const admin = esAdmin || funcion === 'todas';
  return { admin, funcion, ...Object.fromEntries(PERMISOS.map((p) => [p, admin || Boolean(POR_FUNCION[funcion]?.includes(p))])) };
}

/** Primer tramo de la ruta del menú → permiso que lo muestra. Un menú sin permiso aquí no se muestra. */
const PERMISO_MENU = {
  inicio: 'ver', preocupacional: 'ver', postocupacional: 'ver', control: 'ver', incapacidades: 'ver', depurados: 'programar', medicos: 'programar', enfermeria: 'programar', empresas: 'programar',
  fichas: 'fichas', bloqueos: 'programar', signos: 'signos', revision: 'revisar', 'recepcion-rayos-x': 'recepcion', 'recepcion-laboratorio': 'recepcion', historial: 'clinico',
  'informes-rayos-x': 'radiologia', 'informes-laboratorio': 'laboratorio', reportes: 'reportes', seguimiento: 'ver', 'registro-administrativo': 'programar',
  usuarios: 'admin', configuracion: 'admin', auditoria: 'admin',
};

const funcionDe = async (usuarioId) => (await prisma.mdtFuncion.findFirst({ where: { usuarioId: Number(usuarioId) } }))?.funcion ?? null;

/** Del menú lateral de este módulo deja solo lo que usa la función de la persona. Los menús de otros módulos pasan igual. */
async function filtrarMenus(menus, usuario) {
  if (usuario?.rolCodigo === 'admin' || !menus.some((m) => m.mns_ruta.startsWith(`${RUTA_MODULO}/`))) return menus;
  const permisos = permisosDe(false, await funcionDe(usuario?.id));
  return menus.filter((m) => permisos[PERMISO_MENU[m.mns_ruta.slice(RUTA_MODULO.length + 1).split('/')[0]]]);
}

/** Comprueba el acceso al módulo y carga la función de la persona en la sede de la sesión. */
const cargarAcceso = asyncHandler(async (req, _res, next) => {
  if (esSesionPrincipal(req) && !req.sedeOperacionId) {
    throw new ApiError(400, 'principal_seleccione_sede', 'Seleccione la sucursal en la barra de Servidor principal.');
  }
  const { id, rolId, rolCodigo } = req.usuario;
  const modulos = rolId ? await listarModulos({ rolId, usuarioId: id }) : [];
  if (!modulos.some((m) => m.mdl_ruta === RUTA_MODULO)) {
    throw new ApiError(403, 'no_autorizado', 'No tiene acceso a Medicina del Trabajo.');
  }
  const cuenta = await prisma.usuario.findUnique({ where: { id: Number(id) }, select: { nombre: true, apellido: true, usuario: true } });
  if (!cuenta) throw new ApiError(401, 'no_autenticado', 'La cuenta ya no existe.');
  req.mdt = {
    usuario: { id: Number(id), nombre: `${cuenta.nombre} ${cuenta.apellido}`.trim() || cuenta.usuario },
    ...permisosDe(rolCodigo === 'admin', await funcionDe(id)),
  };
  next();
});

const exigir = (permiso) => (req, _res, next) =>
  next(req.mdt?.[permiso] ? undefined : new ApiError(403, 'no_autorizado', 'Su función no permite esta acción en Medicina del Trabajo.'));

module.exports = { FUNCIONES, RUTA_MODULO, PERMISO_MENU, permisosDe, filtrarMenus, cargarAcceso, exigir };
