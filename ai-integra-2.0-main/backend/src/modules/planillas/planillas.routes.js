const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./planillas.controller');

// Las de una empresa se montan bajo /api/empresas/:empresaId/planillas, porque
// una planilla no existe sin su empresa. Las operaciones sobre una planilla ya
// creada cuelgan de /api/planillas/:id, que la identifica sola.
const porEmpresa = Router({ mergeParams: true });
porEmpresa.get('/', authJwt, controller.listarPorEmpresa);
porEmpresa.post('/', authJwt, controller.crear);

const porId = Router();
porId.get('/:id', authJwt, controller.obtener);
porId.put('/:id', authJwt, controller.actualizar);
porId.delete('/:id', authJwt, controller.eliminar);

module.exports = { porEmpresa, porId };
