const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const { menusPermitidos, exigirSede, permiso } = require('./fichaje.acceso');
const service = require('./fichaje.service');
const { notificar } = require('./fichaje.socket');

const router = Router();
router.use(authJwt, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.use(require('./fichaje.extra'));

router.get('/accesos', asyncHandler(async (req, res) => {
  const data = await menusPermitidos(req.usuario);
  res.json({ data });
}));
router.post('/turnos/:id/llegada', permiso('turnos'),
  operacion('turnos', service.registrarLlegada, ['turnos', 'signos-vitales', 'consultorios']));

router.get('/llamados', permiso('llamados'), asyncHandler(async (req, res) => {
  res.json({ data: await service.tablero(req.fichajeSedeId) });
}));

router.post('/llamados/consulta-externa/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
    throw new ApiError(400, 'reserva_invalida', 'Identificador de turno inválido.');
  }
  const sedeId = exigirSede(req);
  const data = await service.llamarDesdeConsultaExterna({ id, sedeId, usuario: req.usuario }, req.body);
  notificar(sedeId, 'llamados', 'signos-vitales', 'consultorios');
  res.json({ data });
}));

for (const seccion of ['signos-vitales', 'consultorios']) {
  router.get(`/${seccion}/cola`, permiso(seccion), asyncHandler(async (req, res) => {
    res.json({ data: await service.cola(seccion, req.fichajeSedeId, req.usuario) });
  }));
  router.post(`/${seccion}/:id/llamar`, permiso(seccion), operacion(seccion, service.llamar, ['llamados', seccion]));
}

router.post('/signos-vitales/:id/registro', permiso('signos-vitales'),
  operacion('signos-vitales', service.guardarSignos, ['signos-vitales', 'consultorios', 'turnos']));
router.post('/consultorios/:id/iniciar', permiso('consultorios'),
  operacion('consultorios', service.iniciar, ['consultorios', 'turnos', 'gestion-consultorios']));
router.get('/consultorios/:id/borrador', permiso('consultorios'), operacion('consultorios', service.obtenerBorrador));
router.put('/consultorios/:id/borrador', permiso('consultorios'),
  operacion('consultorios', (ctx, body) => service.guardarConsulta(ctx, body, true)));
router.post('/consultorios/:id/finalizar', permiso('consultorios'),
  operacion('consultorios', (ctx, body) => service.guardarConsulta(ctx, body, false), ['consultorios', 'turnos', 'gestion-consultorios']));

router.get('/gestion-consultorios/ocupacion', permiso('gestion-consultorios'), asyncHandler(async (req, res) => {
  res.json({ data: await service.ocupacion(req.fichajeSedeId) });
}));
router.post('/gestion-consultorios/:id/liberar', permiso('gestion-consultorios'),
  operacion('gestion-consultorios', service.liberarConsultorio, ['gestion-consultorios', 'consultorios', 'turnos']));

function operacion(seccion, accion, secciones = []) {
  return asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
      throw new ApiError(400, 'reserva_invalida', 'Identificador de turno inválido.');
    }
    const data = await accion({ id, seccion, sedeId: req.fichajeSedeId, usuario: req.usuario }, req.body);
    if (secciones.length) notificar(req.fichajeSedeId, ...secciones);
    res.json({ data: data ?? null });
  });
}

module.exports = router;
