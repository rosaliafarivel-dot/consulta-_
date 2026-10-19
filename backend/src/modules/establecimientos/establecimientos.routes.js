const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./establecimientos.controller');

const router = Router();

// Público (sin JWT): la pantalla de login necesita listar los establecimientos
// para el selector antes de que exista una sesión.
router.get('/', controller.listar);

// Alta/edición sí requieren sesión de administrador — es la que faltaba en
// todo el backend (Configurar solo simulaba el guardado en memoria).
router.post('/', authJwt, requireRole('admin'), controller.crear);
router.put('/:id', authJwt, requireRole('admin'), controller.actualizar);

module.exports = router;
