const asyncHandler = require('../../middleware/async-handler');
const service = require('./consulta-externa.service');
const docConsulta = require('../trazabilidad-documental/consulta-externa');
const registroDocumental = require('../trazabilidad-documental/documentos.service');

const estadoAfiliado = asyncHandler(async (req, res) => {
  const data = await service.obtenerEstadoAfiliado(req.params.personaId);
  res.json({ data });
});

const listarCarpetasGarantia = asyncHandler(async (req, res) => {
  const soloRetenidos = req.query.soloRetenidos === 'true' || req.query.soloRetenidos === '1';
  const personaId = req.query.personaId ? Number(req.query.personaId) : null;
  const data = await service.listarCarpetasGarantia({ soloRetenidos, personaId });
  res.json({ data });
});

const abrirCarpetaGarantia = asyncHandler(async (req, res) => {
  const data = await service.abrirCarpetaGarantia(req.body || {}, req.usuario?.id);
  res.status(201).json({ data });
});

const devolverCarnetGarantia = asyncHandler(async (req, res) => {
  const data = await service.devolverCarnetGarantia(req.params.id, req.body || {});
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

const comprobanteGarantiaPdf = asyncHandler(async (req, res) => {
  const doc = await docConsulta.comprobanteGarantiaCarnet(req.params.id, req.usuario);
  registroDocumental.enviar(res, doc);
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
  listarCarpetasGarantia,
  abrirCarpetaGarantia,
  devolverCarnetGarantia,
  admisionDirectaAfiliado,
  emitirDm11,
  emitirTransferencia,
  comprobanteGarantiaPdf,
  listarConsultoresExternos,
  crearConsultorExterno,
  actualizarConsultorExterno,
};
