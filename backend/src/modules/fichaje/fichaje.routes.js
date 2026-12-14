const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const { menusPermitidos, permiso } = require('./fichaje.acceso');
const service = require('./fichaje.service');
const { notificar } = require('./fichaje.socket');

const router = Router();
router.use(authJwt, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.use(require('./fichaje.extra'));

router.get('/accesos', asyncHandler(async (req, res) => {
  const data = await menusPermitidos(req.usuario);
  res.json({ data });
}));

router.get('/llamados', permiso('llamados'), asyncHandler(async (req, res) => {
  res.json({ data: await service.tablero(req.fichajeSedeId) });
}));

for (const seccion of ['signos-vitales', 'consultorios']) {
  router.get(`/${seccion}/cola`, permiso(seccion), asyncHandler(async (req, res) => {
    res.json({ data: await service.cola(seccion, req.fichajeSedeId, req.usuario) });
  }));

  router.post(`/${seccion}/:id/llamar`, permiso(seccion), operacion(seccion, service.llamar, ['llamados', seccion]));
}

router.post(
  '/consultorios/:id/iniciar',
  permiso('consultorios'),
  operacion('consultorios', service.iniciar, ['consultorios', 'turnos', 'gestion-consultorios']),
);

router.get('/gestion-consultorios/ocupacion', permiso('gestion-consultorios'), asyncHandler(async (req, res) => {
  res.json({ data: await service.ocupacion(req.fichajeSedeId) });
}));

router.post(
  '/gestion-consultorios/:id/liberar',
  permiso('gestion-consultorios'),
  operacion('gestion-consultorios', service.liberarConsultorio, ['gestion-consultorios', 'consultorios', 'turnos']),
);

function operacion(seccion, accion, seccionesNotificar = []) {
  return asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
      throw new ApiError(400, 'reserva_invalida', 'Identificador inválido.');
    }
    const data = await accion({ id, seccion, sedeId: req.fichajeSedeId, usuario: req.usuario }, req.body);
    if (seccionesNotificar.length) notificar(req.fichajeSedeId, ...seccionesNotificar);
    res.json({ data: data ?? null });
  });
}

module.exports = router;
