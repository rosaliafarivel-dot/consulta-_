const { Router } = require('express');
const { requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const s = require('./libros.service');
const { ROL_ENFERMERIA_EXCLUSIVA } = require('../../middleware/enfermeria-exclusiva');

const router = Router();
const lectura = requireRole('admin', 'jefatura_enfermeria', 'enfermeria', 'medico', ROL_ENFERMERIA_EXCLUSIVA);
const registro = lectura;
const jefatura = requireRole('admin', 'jefatura_enfermeria', ROL_ENFERMERIA_EXCLUSIVA);
const quien = (req) => Number(req.usuario.id);
const h = (fn) => asyncHandler(async (req, res) => {
  const data = await fn(req);
  res.status(req.method === 'POST' ? 201 : 200).json({ data });
});

// Catálogo común
router.get('/servicios', lectura, h(() => s.listarServiciosInforme()));

// Cuaderno de internación
router.get('/internacion', lectura, h((req) => s.listarInternacion(req.query)));
router.get('/internacion/resumen', lectura, h((req) => s.resumenInternacion(req.query.fecha)));
router.post('/internacion', registro, h((req) => s.registrarInternacion(req.body, quien(req))));
router.patch('/internacion/:id', registro, h((req) => s.actualizarInternacion(req.params.id, req.body)));
router.post('/internacion/:id/egreso', registro, h((req) => s.registrarEgreso(req.params.id, req.body)));

// Cuaderno de atención de pacientes en emergencia
router.get('/emergencia', lectura, h((req) => s.listarEmergencia(req.query)));
router.get('/emergencia/resumen', lectura, h((req) => s.resumenEmergencia(req.query.fecha)));
router.post('/emergencia', registro, h((req) => s.registrarEmergencia(req.body, quien(req))));
router.patch('/emergencia/:id', registro, h((req) => s.actualizarEmergencia(req.params.id, req.body)));

// Informe diario de producción por servicios
router.get('/informe-diario', lectura, h((req) => s.obtenerInformeDiario(req.query.fecha)));
router.put('/informe-diario/fila', registro, h((req) => s.guardarFilaInforme(req.body, quien(req))));
router.post('/informe-diario/cerrar', jefatura, h((req) => s.cerrarInformeDiario(req.body, quien(req))));
router.post('/informe-diario/reabrir', jefatura, h((req) => s.reabrirInformeDiario(req.body)));
router.get('/informe-diario/columnas', lectura, h(() => s.listarColumnasInforme(true)));
router.post('/informe-diario/columnas', jefatura, h((req) => s.guardarColumna(req.body)));
router.patch('/informe-diario/columnas/:id', jefatura, h((req) => s.guardarColumna(req.body, req.params.id)));
router.post('/informe-diario/columnas/validar', jefatura, h(() => s.validarColumnas()));

module.exports = router;
