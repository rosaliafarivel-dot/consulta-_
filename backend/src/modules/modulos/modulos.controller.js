const asyncHandler = require('../../middleware/async-handler');
const service = require('./modulos.service');

const listar = asyncHandler(async (req, res) => {
  // Un usuario normal sólo recibe los módulos efectivos de su propia sesión.
  // El administrador conserva la matriz completa para la pantalla de permisos.
  const data = req.usuario.rolCodigo === 'admin'
    ? await service.listarModulos({ rolId: req.query.rolId })
    : await service.listarModulos({ rolId: req.usuario.rolId, usuarioId: req.usuario.id });
  res.json({ data });
});

const menusDeModulo = asyncHandler(async (req, res) => {
  const data = await service.listarMenusDeModulo(req.params.id, req.usuario?.rolId);
  res.json({ data });
});

module.exports = { listar, menusDeModulo };
