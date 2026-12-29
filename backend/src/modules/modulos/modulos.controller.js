const asyncHandler = require('../../middleware/async-handler');
const service = require('./modulos.service');
const { filtrarMenus } = require('../almacenes-prueba/acceso');
const { filtrarMenus: filtrarMenusMedicina } = require('../medicina-trabajo/acceso');
const { ROL_ENFERMERIA_EXCLUSIVA } = require('../../middleware/enfermeria-exclusiva');

const listar = asyncHandler(async (req, res) => {
  // Un usuario normal sólo recibe los módulos efectivos de su propia sesión.
  // El administrador conserva la matriz completa para la pantalla de permisos.
  const data = req.usuario.rolCodigo === 'admin'
    ? await service.listarModulos({ rolId: req.query.rolId })
    : await service.listarModulos({ rolId: req.usuario.rolId, usuarioId: req.usuario.id });
  res.json({ data: req.usuario.rolCodigo === ROL_ENFERMERIA_EXCLUSIVA
    ? data.filter(modulo => modulo.mdl_ruta === '/enfermeria') : data });
});

const menusDeModulo = asyncHandler(async (req, res) => {
  const menus = await service.listarMenusDeModulo(req.params.id, req.usuario?.rolId, req.usuario?.rolCodigo);
  res.json({ data: await filtrarMenusMedicina(await filtrarMenus(menus, req.usuario), req.usuario) });
});

module.exports = { listar, menusDeModulo };
