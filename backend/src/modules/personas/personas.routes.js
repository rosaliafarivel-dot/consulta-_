const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./personas.controller');
const foto = require('./personas-foto.controller');
const asyncHandler = require('../../middleware/async-handler');
const { buscarEnPlanillas } = require('../empresas/planilla-afiliacion.service');

const router = Router();

// Escritura del padrón restringida a afiliación/administración. Las rutas
// antiguas de asegurados/beneficiarios no tenían ninguna restricción de rol.
const puedeEscribir = requireRole('admin', 'recepcionista');

router.get('/', authJwt, controller.listar);
router.get('/verificar-derechos', authJwt, controller.verificarDerechos);
router.post('/informe-vigencia/correlativo', authJwt, controller.correlativoInformeVigencia);
router.get('/sugerencias-reserva', authJwt, controller.sugerenciasReserva);
router.get('/matricula-previa', authJwt, puedeEscribir, controller.preverMatricula);
router.get('/precarga-planilla', authJwt, puedeEscribir, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ data: await buscarEnPlanillas(req.query, req) });
}));
router.get('/:id', authJwt, controller.obtener);
router.get('/:id/beneficiarios', authJwt, controller.beneficiarios);
router.get('/:id/foto', authJwt, foto.obtener);
router.put('/:id/foto', authJwt, puedeEscribir, foto.recibirFoto, foto.guardar);
router.delete('/:id/foto', authJwt, puedeEscribir, foto.eliminar);
router.post('/', authJwt, puedeEscribir, controller.crear);
router.post('/grupo-familiar', authJwt, puedeEscribir, controller.guardarGrupo);
router.put('/:id/grupo-familiar', authJwt, puedeEscribir, controller.guardarGrupo);
router.put('/:id', authJwt, puedeEscribir, controller.actualizar);

module.exports = router;
