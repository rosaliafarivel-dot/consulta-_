const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const service = require('./incapacidades.service');
const reingresos = require('./reingresos.service');
const historial = require('./historial.service');
const ApiError = require('../../utils/api-error');
const { listarModulos } = require('../modulos/modulos.service');
const { TRANSICIONES } = require('../../utils/incapacidad');
const router = Router();
router.get('/reportes/mensual.xlsx', authJwt, asyncHandler(async (req, res) => {
  const archivo = await service.reporteMensual(req.query);
  res.set('Cache-Control', 'private, no-store')
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .attachment(`incapacidades-${req.query.gestion}-${String(req.query.mes).padStart(2, '0')}.xlsx`)
    .send(Buffer.from(archivo));
}));

// Muestra lo que hace cada persona: solo administradores, y cada uno lo de su sede.
router.get('/historial.xlsx', authJwt, requireRole('admin'), asyncHandler(async (req, res) => {
  const archivo = await historial.excel(req.query);
  res.set('Cache-Control', 'private, no-store')
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .attachment('historial-de-actividad.xlsx')
    .send(Buffer.from(archivo));
}));
router.get('/historial/usuarios', authJwt, requireRole('admin'), asyncHandler(async (req, res) =>
  res.set('Cache-Control', 'private, no-store').json({ data: await historial.listarUsuarios(req.query) })));
router.get('/historial', authJwt, requireRole('admin'), asyncHandler(async (req, res) =>
  res.set('Cache-Control', 'private, no-store').json({ data: await historial.listar(req.query) })));
router.post('/:id/impresion', authJwt, asyncHandler(async (req, res) => {
  await historial.registrarImpresion(req.params.id, req);
  res.status(201).json({ data: { registrado: true } });
}));

const puedeGestionarReingresos = requireRole(...reingresos.ROLES_REINGRESO);
const accesoSubsidios = asyncHandler(async (req, _res, next) => {
  const modulos = await listarModulos({ rolId: req.usuario.rolId, usuarioId: req.usuario.id });
  if (!req.usuario.rolId || !modulos.some(({ mdl_ruta }) => mdl_ruta === '/subsidios')) {
    throw new ApiError(403, 'no_autorizado', 'No tiene acceso al módulo de Subsidios');
  }
  next();
});

router.get('/reingresos', authJwt, puedeGestionarReingresos, accesoSubsidios, asyncHandler(async (req, res) => {
  res.json({ data: await reingresos.listar(req.query) });
}));
router.post('/:id/reingreso', authJwt, puedeGestionarReingresos, accesoSubsidios, asyncHandler(async (req, res) => {
  const { registro, creado } = await reingresos.registrar(req.params.id, req.body ?? {}, req);
  res.status(creado ? 201 : 200).json({ data: registro });
}));

router.get('/asegurados/:id/kardex', authJwt, accesoSubsidios, asyncHandler(async (req,res) =>
  res.set('Cache-Control','private, no-store').json({data: await service.kardex(req.params.id)})));
router.get('/catalogo', authJwt, asyncHandler(async (req, res) => res.json({ data: await service.catalogo(req.query.solo === 'contingencias') })));
router.get('/asegurados/:id/empresa', authJwt, asyncHandler(async (req, res) =>
  res.set('Cache-Control', 'private, no-store').json({ data: await service.empresaRegistrada(req.params.id) })));
router.get('/opciones/:tipo', authJwt, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store').json({ data: await service.buscarOpciones(req.params.tipo, req.query.q) });
}));
router.get('/reglas-subsidio', authJwt, requireRole('admin', 'asuss'), asyncHandler(async (req, res) => res.json({ data: await service.reglasSubsidio() })));
router.get('/reconocimientos/lista', authJwt, asyncHandler(async (req, res) => res.json({ data: await service.listarReconocimientos() })));
router.get('/', authJwt, asyncHandler(async (req, res) => res.json({ data: await service.listar(req.query) })));
router.get('/:id/empleador', authJwt, asyncHandler(async (req, res) => res.json({ data: await service.obtener(req.params.id, true) })));
router.patch('/:id/correccion-justificada', authJwt, requireRole('admin', 'recepcionista'), asyncHandler(async (req, res) => {
  res.json({ data: await service.corregirConJustificacion(req.params.id, req.body || {}, req) });
}));
router.get('/:id', authJwt, requireRole('admin', 'medico', 'enfermeria', 'asuss'), asyncHandler(async (req, res) => res.json({ data: await service.obtener(req.params.id) })));
router.post('/', authJwt, asyncHandler(async (req, res) => res.status(201).json({ data: await service.crear(req.body || {}, req) })));
router.post('/:id/calcular-subsidio', authJwt, asyncHandler(async (req, res) => res.status(201).json({ data: await service.calcularSubsidio(req.params.id, req) })));
router.post('/:id/ausencia', authJwt, asyncHandler(async (req, res) => res.status(201).json({ data: await service.registrarAusencia(req.params.id, req.body || {}, req) })));
router.post('/:id/pago', authJwt, asyncHandler(async (req, res) => res.status(201).json({ data: await service.registrarPago(req.params.id, req.body || {}, req) })));
router.post('/:id/solicitud-reconocimiento', authJwt, asyncHandler(async (req, res) => res.status(201).json({ data: await service.solicitarReconocimiento(req.params.id, req) })));
Object.keys(TRANSICIONES).forEach((accion) => router.post(`/:id/${accion}`, authJwt, asyncHandler(async (req, res) => res.json({ data: await service.transicionar(req.params.id, accion, req.body || {}, req) }))));
module.exports = router;
