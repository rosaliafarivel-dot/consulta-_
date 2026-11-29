const { Router } = require('express');
const c = require('./notificaciones.controller');

// Sin permiso por módulo: cada usuario ve y gestiona únicamente sus propias notificaciones
// (igual que en Farmadoc, donde la bandeja no dependía de la matriz de permisos).
const router = Router();

router.get('/', c.listar);
router.get('/resumen', c.resumen);
router.post('/leer-todas', c.marcarTodas);
router.patch('/:id/leida', c.marcarLeida);

module.exports = router;
