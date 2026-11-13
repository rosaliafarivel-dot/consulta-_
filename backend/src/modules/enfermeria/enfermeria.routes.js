const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./enfermeria.controller');
const { ROL_ENFERMERIA_EXCLUSIVA } = require('../../middleware/enfermeria-exclusiva');
const prisma = require('../../config/prisma-client');
const asyncHandler = require('../../middleware/async-handler');
const almacenes = require('../almacenes/almacenes.controller');

const router = Router();
router.use(authJwt);
// La jefatura de enfermería también registra pacientes, signos vitales y pedidos.
const puedeAtender = requireRole('admin', 'medico', 'enfermeria', 'jefatura_enfermeria', ROL_ENFERMERIA_EXCLUSIVA);
router.get('/usuarios-turnos', puedeAtender, asyncHandler(async (req, res) => {
  const usuarios = await prisma.usuario.findMany({
    where: { estado: 'activo', rol: { codigo: { in: ['enfermeria', 'jefatura_enfermeria', ROL_ENFERMERIA_EXCLUSIVA] } } },
    select: { id: true, nombre: true, apellido: true, usuario: true, estado: true },
    orderBy: { apellido: 'asc' },
  });
  res.json({ data: usuarios.map(u => ({ srs_id: u.id, srs_nombre: u.nombre, srs_apellido: u.apellido, srs_usuario: u.usuario, srs_estado: u.estado })) });
}));
router.get('/almacenes', puedeAtender, almacenes.listarEnfermeria);
router.post('/almacenes', puedeAtender, (req, res, next) => {
  req.body = { ...req.body, alm_tipo: 'enfermeria' };
  next();
}, almacenes.crear);
router.get('/censo', controller.obtenerCenso);
router.patch('/censo/pacientes/:id', puedeAtender, controller.actualizarFichaCenso);
router.post('/censo/movimientos', puedeAtender, controller.registrarMovimientoCenso);
router.post('/censo/cierres', puedeAtender, controller.cerrarCenso);
router.get('/censo/cierres', controller.listarCierresCenso);
router.get('/pacientes', controller.pacientes);
router.get('/signos-vitales', controller.signosVitales);
router.post('/signos-vitales', puedeAtender, controller.crearSignosVitales);
router.get('/alertas', controller.alertasClinicas);
router.get('/prescripciones', controller.prescripciones);
router.get('/notas', controller.listarNotas);
router.post('/notas', puedeAtender, controller.crearNota);
router.get('/planes', controller.listarPlanes);
router.post('/planes', puedeAtender, controller.crearPlan);
router.patch('/planes/:id', puedeAtender, controller.actualizarPlan);
router.get('/balances', controller.listarBalances);
router.post('/balances', puedeAtender, controller.crearBalance);
router.get('/valoraciones', controller.listarValoraciones);
router.post('/valoraciones', puedeAtender, controller.crearValoracion);
router.get('/administraciones', controller.listarAdministraciones);
router.post('/administraciones', puedeAtender, controller.crearAdministracion);
router.patch('/administraciones/:id', puedeAtender, controller.actualizarAdministracion);
router.get('/turnos', controller.listarTurnos);
router.post('/turnos', puedeAtender, controller.crearTurno);
router.patch('/turnos/:id', puedeAtender, controller.actualizarTurno);
router.get('/produccion', controller.listarProduccion);
router.post('/produccion', puedeAtender, controller.guardarProduccion);
router.get('/pedidos', controller.listarPedidos);
router.post('/pedidos', puedeAtender, controller.crearPedido);
// Turnos, rol mensual y rotación del personal de enfermería (padrón propio, sin RRHH)
router.use('/gestion', require('./turnos-personal.routes'));
// Cuadernos de internación y emergencia, e informe diario por servicios.
router.use('/libros', require('./libros.routes'));
module.exports = router;
