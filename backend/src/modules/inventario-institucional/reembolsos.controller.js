const asyncHandler = require('../../middleware/async-handler');
const s = require('./reembolsos.service');
const { alcanceDe } = require('./alcance');

module.exports = {
  crear: asyncHandler(async (req, res) => {
    const alcance = await alcanceDe(req.usuario);
    res.status(201).json({ data: await s.crear(req.usuario.id, req.body || {}, alcance) });
  }),
  listar: asyncHandler(async (req, res) => {
    const alcance = await alcanceDe(req.usuario);
    res.json({ data: await s.listar(req.query, alcance) });
  }),
  detalle: asyncHandler(async (req, res) => {
    const alcance = await alcanceDe(req.usuario);
    res.json({ data: await s.detalle(req.params.id, alcance) });
  }),
};
