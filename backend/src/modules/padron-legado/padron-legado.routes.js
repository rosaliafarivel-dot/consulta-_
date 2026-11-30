const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./padron-legado.controller');

const router = Router();

// Las filas rechazadas traen los datos crudos del padrón anterior (CI, nombre,
// fecha de nacimiento): solo administración, que es quien sanea.
const soloAdmin = requireRole('admin');

router.get('/resumen', authJwt, soloAdmin, controller.resumen);
router.get('/rechazadas', authJwt, soloAdmin, controller.rechazadas);
router.get('/persona/:personaId', authJwt, requireRole('admin', 'recepcionista'), controller.dePersona);

module.exports = router;
