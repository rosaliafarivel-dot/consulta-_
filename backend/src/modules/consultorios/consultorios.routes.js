const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./consultorios.controller');

const router = Router();
const { permiso } = require('../fichaje/fichaje.acceso');

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, (req, res, next) => req.fichajeSeccion === 'gestion-consultorios'
  ? next() : permiso('gestion-consultorios')(req, res, next), controller.actualizar);

module.exports = router;
