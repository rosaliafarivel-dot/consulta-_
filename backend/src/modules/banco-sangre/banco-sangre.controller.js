const asyncHandler = require('../../middleware/async-handler');
const service = require('./banco-sangre.service');

const listarDonantes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarDonantes() });
});

const crearDonante = asyncHandler(async (req, res) => {
  const { ci, nombre, tipoSangre, telefono } = req.body || {};
  const data = await service.crearDonante({ ci, nombre, tipoSangre, telefono });
  res.status(201).json({ data });
});

const listarUnidades = asyncHandler(async (req, res) => {
  const { estado, tipoSangre } = req.query || {};
  res.json({ data: await service.listarUnidades({ estado, tipoSangre }) });
});

const ingresarUnidad = asyncHandler(async (req, res) => {
  const { tipoSangre, componente, donanteId, fechaExtraccion, fechaVencimiento } = req.body || {};
  const data = await service.ingresarUnidad({ tipoSangre, componente, donanteId, fechaExtraccion, fechaVencimiento });
  res.status(201).json({ data });
});

const descartarUnidad = asyncHandler(async (req, res) => {
  const { motivo } = req.body || {};
  const data = await service.descartarUnidad(req.params.id, motivo);
  res.json({ data });
});

const listarSolicitudes = asyncHandler(async (req, res) => {
  const { ci, estado } = req.query || {};
  res.json({ data: await service.listarSolicitudes({ ci, estado }) });
});

const crearSolicitud = asyncHandler(async (req, res) => {
  const {
    personaId, ci, paciente, medicoId, tipoSangreRequerido, componenteRequerido, cantidadUnidades, urgente,
  } = req.body || {};
  const data = await service.crearSolicitud({
    personaId, ci, paciente, medicoId, tipoSangreRequerido, componenteRequerido, cantidadUnidades, urgente,
  });
  res.status(201).json({ data });
});

const autorizarSolicitud = asyncHandler(async (req, res) => {
  const data = await service.autorizarSolicitud(req.params.id);
  res.json({ data });
});

const transfundir = asyncHandler(async (req, res) => {
  const data = await service.transfundir(req.params.id);
  res.json({ data });
});

const cancelarSolicitud = asyncHandler(async (req, res) => {
  const data = await service.cancelarSolicitud(req.params.id);
  res.json({ data });
});

module.exports = {
  listarDonantes,
  crearDonante,
  listarUnidades,
  ingresarUnidad,
  descartarUnidad,
  listarSolicitudes,
  crearSolicitud,
  autorizarSolicitud,
  transfundir,
  cancelarSolicitud,
};
