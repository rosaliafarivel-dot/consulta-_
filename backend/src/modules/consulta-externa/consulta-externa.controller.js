const asyncHandler = require('../../middleware/async-handler');
const service = require('./consulta-externa.service');

const estadoAfiliado = asyncHandler(async (req, res) => {
  const data = await service.obtenerEstadoAfiliado(req.params.personaId);
  res.json({ data });
});

const admisionDirectaAfiliado = asyncHandler(async (req, res) => {
  const data = await service.admisionDirectaAfiliado(req.body || {}, req.usuario);
  res.status(201).json({ data });
});

const emitirDm11 = asyncHandler(async (req, res) => {
  const data = await service.emitirSolicitudDm11(req.body || {}, req.usuario);
  res.status(201).json({ data });
});

const emitirTransferencia = asyncHandler(async (req, res) => {
  const data = await service.emitirSolicitudDm11({ ...(req.body || {}), tipoDerivacion: 'TRANSFERENCIA' }, req.usuario);
  res.status(201).json({ data });
});

const listarConsultoresExternos = asyncHandler(async (req, res) => {
  const incluirInactivos = req.query.incluirInactivos === 'true' || req.query.incluirInactivos === '1';
  const data = await service.listarConsultoresExternos({ incluirInactivos });
  res.json({ data });
});

const crearConsultorExterno = asyncHandler(async (req, res) => {
  const data = await service.crearConsultorExterno(req.body || {});
  res.status(201).json({ data });
});

const actualizarConsultorExterno = asyncHandler(async (req, res) => {
  const data = await service.actualizarConsultorExterno(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = {
  estadoAfiliado,
  admisionDirectaAfiliado,
  emitirDm11,
  emitirTransferencia,
  listarConsultoresExternos,
  crearConsultorExterno,
  actualizarConsultorExterno,
};
