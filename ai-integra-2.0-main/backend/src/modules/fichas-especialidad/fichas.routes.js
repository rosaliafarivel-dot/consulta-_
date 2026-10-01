const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./fichas.controller');

const router = Router();

// El tipo de ficha va en la ruta (`ginecologica`, `obstetrica`, `pediatrica`,
// `oftalmologica`); el servicio rechaza cualquier otro.
router.get('/:tipo', authJwt, controller.listar);
router.post('/:tipo', authJwt, requireRole('admin', 'medico'), controller.crear);

module.exports = router;
