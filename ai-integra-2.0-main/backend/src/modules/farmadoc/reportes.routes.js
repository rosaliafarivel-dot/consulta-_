const { Router } = require('express');
const { requierePermiso } = require('./farmadoc.permisos');
const c = require('./reportes.controller');

const router = Router();

router.get('/dashboard', requierePermiso('reportes', 'ver'), c.dashboard);
router.get('/exportar', requierePermiso('reportes', 'ver'), c.exportar);

module.exports = router;
