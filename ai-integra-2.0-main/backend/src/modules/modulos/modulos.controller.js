const asyncHandler = require('../../middleware/async-handler');
const service = require('./modulos.service');

const listar = asyncHandler(async (req, res) => {
  const { rolId } = req.query;
  const data = await service.listarModulos({ rolId });
  res.json({ data });
});

const menusDeModulo = asyncHandler(async (req, res) => {
  const data = await service.listarMenusDeModulo(req.params.id, req.usuario?.rolId);
  res.json({ data });
});

module.exports = { listar, menusDeModulo };
