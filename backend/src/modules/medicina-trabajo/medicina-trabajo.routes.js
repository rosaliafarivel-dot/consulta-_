const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const { cargarAcceso, exigir } = require('./acceso');
const { buscarOpciones } = require('../incapacidades/incapacidades.service');
const examenes = require('./examenes.service');
const catalogos = require('./catalogos.service');
const administracion = require('./administracion.service');
const turnos = require('./turnos.service');
const signos = require('./signos.service');
const informes = require('./informes.service');
const certificados = require('./certificados.service');
const incapacidades = require('./incapacidades.service');
const registros = require('./registros.service');
const consultas = require('./consultas.service');
const reportes = require('./reportes.service');

const router = Router();
router.use(authJwt, cargarAcceso);

const responder = (fn, estado = 200) => asyncHandler(async (req, res) => { res.status(estado).json({ data: (await fn(req)) ?? { ok: true } }); });
const quien = (req) => req.mdt.usuario;
const [ver, programar, admin, fichas, clinico, recepcion] = ['ver', 'programar', 'admin', 'fichas', 'clinico', 'recepcion'].map(exigir);
const tomarSignos = exigir('signos');
const revisar = exigir('revisar');

router.get('/contexto', responder((req) => administracion.contexto(req.mdt)));
router.get('/inicio', ver, responder(() => examenes.inicio()));

// ── Catálogos de INTEGRA (solo lectura) ──────────────────────────
router.get('/empresas', programar, responder((req) => catalogos.listarEmpresas(req.query)));
router.get('/empresas/opciones', ver, responder(() => catalogos.opcionesEmpresa()));
router.get('/medicos', programar, responder((req) => catalogos.listarMedicos(req.mdt.admin)));
router.put('/medicos/:id', admin, responder((req) => catalogos.guardarMedico(req.params.id, req.body, quien(req))));
router.get('/diagnosticos', revisar, responder((req) => buscarOpciones('diagnostico', req.query.q))); // CIE-10
router.get('/enfermeria', programar, responder(() => catalogos.listarEnfermeria()));

// ── Programación de Pre, Post y Control ──────────────────────────
router.get('/fichas', programar, responder((req) => examenes.disponibilidad(req.query.fecha)));
for (const [ruta, tipo] of [['preocupacional', 'PRE'], ['postocupacional', 'POST'], ['control', 'CONTROL']]) {
  router.get(`/${ruta}`, ver, responder((req) => examenes.listar(tipo, req.query)));
  router.get(`/${ruta}/coincidencias`, programar, responder((req) => examenes.coincidencias(tipo, req.query)));
  router.post(`/${ruta}`, programar, responder((req) => examenes.crear(tipo, req.body, quien(req)), 201));
  router.get(`/${ruta}/:id(\\d+)`, ver, responder((req) => examenes.obtener(tipo, req.params.id)));
  router.put(`/${ruta}/:id(\\d+)`, programar, responder((req) => examenes.editar(tipo, req.params.id, req.body, quien(req))));
  router.post(`/${ruta}/:id(\\d+)/reprogramar`, programar, responder((req) => examenes.reprogramar(tipo, req.params.id, req.body, quien(req))));
  router.post(`/${ruta}/:id(\\d+)/anular`, programar, responder((req) => examenes.anular(tipo, req.params.id, req.body, quien(req))));
}
router.get('/asegurado', programar, responder((req) => examenes.porMatricula(req.query.matricula)));
router.post('/pacientes/:id(\\d+)/corregir', admin, responder((req) => certificados.corregirPaciente(req.params.id, req.body, quien(req))));

// ── Evaluación de incapacidades ──────────────────────────────────
router.get('/incapacidades', ver, responder((req) => incapacidades.listar(req.query)));
router.get('/incapacidades/opciones', programar, responder(() => incapacidades.opciones()));
router.post('/incapacidades', programar, responder((req) => incapacidades.crear(req.body, quien(req)), 201));
router.get('/incapacidades/:id(\\d+)', ver, responder((req) => incapacidades.obtener(req.params.id)));
router.put('/incapacidades/:id(\\d+)', programar, responder((req) => incapacidades.editar(req.params.id, req.body, quien(req))));
router.post('/incapacidades/:id(\\d+)/programar', programar, responder((req) => incapacidades.programar(req.params.id, req.body, quien(req))));
router.post('/incapacidades/:id(\\d+)/salida', programar, responder((req) => incapacidades.registrarSalida(req.params.id, req.body, quien(req))));
router.post('/incapacidades/:id(\\d+)/anular', programar, responder((req) => incapacidades.anular(req.params.id, req.body, quien(req))));

// ── Fichas de los médicos ────────────────────────────────────────
router.get('/turnos', fichas, responder(() => turnos.tablero()));
router.get('/turnos/pacientes', fichas, responder((req) => turnos.disponibles(req.query)));
router.post('/turnos', fichas, responder((req) => turnos.asignar(req.body, quien(req)), 201));
router.post('/turnos/:id(\\d+)/liberar', fichas, responder((req) => turnos.liberar(req.params.id, req.body, quien(req))));
router.post('/turnos/:id(\\d+)/ausente', fichas, responder((req) => turnos.alternarAusente(req.params.id, quien(req))));
router.get('/bloqueos', programar, responder((req) => turnos.listarBloqueos(req.query)));
router.post('/bloqueos', programar, responder((req) => turnos.bloquear(req.body, quien(req)), 201));
router.delete('/bloqueos/:id(\\d+)', programar, responder((req) => turnos.desbloquear(req.params.id, quien(req))));

// ── Signos vitales ───────────────────────────────────────────────
router.get('/signos', tomarSignos, responder(() => signos.listar()));
router.get('/signos/:turno(\\d+)', tomarSignos, responder((req) => signos.obtener(req.params.turno)));
router.put('/signos/:turno(\\d+)', tomarSignos, responder((req) => signos.guardar(req.params.turno, req.body, quien(req))));
router.post('/signos/:turno(\\d+)/derivar', tomarSignos, responder((req) => signos.derivar(req.params.turno, req.body, quien(req))));

// ── Informes de laboratorio y rayos X ────────────────────────────
for (const [area, permiso] of [['laboratorio', exigir('laboratorio')], ['rayos-x', exigir('radiologia')]]) {
  router.get(`/informes/${area}`, permiso, responder((req) => informes.listar(area, req.query)));
  router.get(`/recepcion/${area}`, recepcion, responder((req) => informes.listarRecepcion(area, req.query)));
  router.post(`/recepcion/${area}/:id(\\d+)`, recepcion, responder((req) => informes.recibir(area, req.params.id, quien(req))));
}
/** Lee el informe el área que lo hizo, quien lo recibe o quien ve la parte clínica; escribe solo el área. */
const areaDelInforme = (req) => (req.params.clase === 'RX' ? 'radiologia' : 'laboratorio');
const leerInforme = (req, res, next) => (['clinico', 'recepcion'].some((p) => req.mdt[p]) ? next() : exigir(areaDelInforme(req))(req, res, next));
router.get('/informe/:id(\\d+)/:clase', leerInforme, responder((req) => informes.obtener(req.params.id, req.params.clase)));
router.put('/informe/:id(\\d+)/:clase', (req, res, next) => exigir(areaDelInforme(req))(req, res, next), responder((req) => informes.guardar(req.params.id, req.params.clase, req.body, quien(req))));

// ── Revisión médica y certificados ───────────────────────────────
router.get('/revision', revisar, responder((req) => certificados.listarRevision(req.mdt)));
router.post('/revision/:turno(\\d+)/atendido', revisar, responder((req) => certificados.alternarAtendido(req.params.turno, req.mdt)));
router.get('/certificados/:id(\\d+)', clinico, responder((req) => certificados.obtener(req.params.id, req.mdt)));
router.put('/certificados/:id(\\d+)', revisar, responder((req) => certificados.guardar(req.params.id, req.body, req.mdt)));

// ── Consultas y registro administrativo ──────────────────────────
router.get('/historial', clinico, responder((req) => consultas.historial(req.query)));
router.get('/seguimiento', ver, responder((req) => consultas.buscarPersonas(req.query.q)));
router.get('/seguimiento/tramites', ver, responder((req) => consultas.tramitesDe(req.query, req.mdt)));
router.get('/registros', programar, responder((req) => registros.listar(req.query)));
router.post('/registros', programar, responder((req) => registros.crear(req.body, quien(req)), 201));
router.delete('/registros/:id(\\d+)', programar, responder((req) => registros.eliminar(req.params.id, quien(req))));

// ── Reportes (cada uno revisa su permiso) ────────────────────────
router.get('/reportes/opciones', ver, responder(() => reportes.opciones()));
router.get('/reportes/:nombre', ver, responder((req) => reportes.generar(req.params.nombre, req.query, req.mdt)));
router.get('/reportes/:nombre/excel', ver, asyncHandler(async (req, res) => {
  const libro = await reportes.aExcel(await reportes.generar(req.params.nombre, req.query, req.mdt));
  res.attachment(`${req.params.nombre}.xlsx`).type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(libro);
}));

// ── Administración ───────────────────────────────────────────────
router.get('/usuarios', admin, responder(() => administracion.listarFunciones()));
router.put('/usuarios/:id', admin, responder((req) => administracion.asignarFuncion(req.params.id, req.body, quien(req))));
router.get('/configuracion', admin, responder(() => administracion.leerConfiguracion()));
router.put('/configuracion', admin, responder((req) => administracion.guardarConfiguracion(req.body, quien(req))));
router.get('/auditoria', admin, responder((req) => administracion.listarAuditoria(req.query)));

module.exports = router;
