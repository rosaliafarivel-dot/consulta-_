const { Router } = require('express');
const { requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const s = require('./turnos-personal.service');
const { ROL_ENFERMERIA_EXCLUSIVA } = require('../../middleware/enfermeria-exclusiva');

const router = Router();
const lectura = requireRole('admin', 'jefatura_enfermeria', 'enfermeria', 'medico', ROL_ENFERMERIA_EXCLUSIVA);
const edicion = requireRole('admin', 'jefatura_enfermeria', ROL_ENFERMERIA_EXCLUSIVA);
const quien = (req) => Number(req.usuario.id);
const h = (fn) => asyncHandler(async (req, res) => {
  const data = await fn(req);
  res.status(req.method === 'POST' ? 201 : 200).json({ data });
});

// Catálogos
router.get('/catalogos', lectura, h(async () => ({ servicios: await s.listarServicios(), grupos: await s.listarGrupos(), tiposTurno: await s.listarTiposTurno() })));
router.post('/servicios', edicion, h((req) => s.guardarServicio(req.body)));
router.patch('/servicios/:id', edicion, h((req) => s.guardarServicio(req.body, req.params.id)));
router.patch('/grupos/:id', edicion, h((req) => s.actualizarGrupo(req.params.id, req.body)));

// Personal (padrón propio de enfermería)
router.get('/personal', lectura, h((req) => s.listarPersonal(req.query)));
router.post('/personal', edicion, h((req) => s.crearPersonal(req.body, quien(req))));
router.patch('/personal/:id', edicion, h((req) => s.actualizarPersonal(req.params.id, req.body)));
router.post('/personal/:id/baja', edicion, h((req) => s.darBaja(req.params.id, req.body, quien(req))));

// Puestos y rotaciones
router.get('/puestos', lectura, h((req) => s.listarPuestos(req.query)));
router.post('/puestos', edicion, h((req) => s.crearPuesto(req.body)));
router.delete('/puestos/:id', edicion, h((req) => s.cerrarPuesto(req.params.id)));
router.get('/rotaciones', lectura, h((req) => s.listarRotaciones(req.query)));
router.post('/rotaciones', edicion, h((req) => s.rotar(req.body, quien(req))));

// Novedades
router.get('/novedades', lectura, h((req) => s.listarNovedades(req.query)));
router.post('/novedades', edicion, h((req) => s.crearNovedad(req.body, quien(req))));
router.delete('/novedades/:id', edicion, h((req) => s.eliminarNovedad(req.params.id)));

// Rol mensual
router.get('/rol/:anio/:mes', lectura, h((req) => s.obtenerRol(req.params.anio, req.params.mes)));
router.post('/rol/generar', edicion, h((req) => s.generarRol(req.body, quien(req))));
router.patch('/rol/:id/estado', edicion, h((req) => s.cambiarEstadoRol(req.params.id, req.body)));
router.patch('/rol-turnos/:id', edicion, h((req) => s.editarTurno(req.params.id, req.body)));
router.get('/rol-turnos/:id/reemplazos', lectura, h((req) => s.sugerirReemplazos(req.params.id)));

// Permutas de turno (cualquier rol de lectura puede solicitarlas; solo jefatura las resuelve)
router.get('/permutas', lectura, h((req) => s.listarPermutas(req.query)));
router.post('/permutas', lectura, h((req) => s.solicitarPermuta(req.body, quien(req))));
router.post('/permutas/:id/resolver', edicion, h((req) => s.resolverPermuta(req.params.id, req.body, quien(req))));

// Importación de plantilla (personal y puestos)
router.post('/importar', edicion, h((req) => s.importarPlantilla(req.body.filas, quien(req))));

// Informes
router.get('/informes-turnos/turnos', lectura, h((req) => s.informeTurnos(req.query)));
router.get('/informes-turnos/cobertura', lectura, h((req) => s.informeCobertura(req.query)));
router.get('/informes-turnos/horas', lectura, h((req) => s.informeHoras(req.query)));
router.get('/informes-turnos/rotacion', lectura, h((req) => s.informeRotacion(req.query)));

module.exports = router;
