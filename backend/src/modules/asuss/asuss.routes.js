const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./asuss.controller');

const router = Router();

router.get('/indicadores', authJwt, requireRole('admin', 'asuss'), controller.listarIndicadores);
router.get('/auditoria', authJwt, requireRole('admin', 'asuss'), controller.listarAuditoria);
router.get('/reportes', authJwt, requireRole('admin', 'asuss'), controller.listarReportes);

module.exports = router;
