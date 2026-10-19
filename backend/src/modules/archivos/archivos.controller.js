const asyncHandler = require('../../middleware/async-handler');
const service = require('./archivos.service');

const listar = asyncHandler(async (req, res) => {
  const { entidadTipo, entidadId } = req.query;
  res.json({ data: await service.listar({ entidadTipo, entidadId }) });
});

const subir = asyncHandler(async (req, res) => {
  const { entidadTipo, entidadId } = req.body || {};
  const data = await service.subir({
    entidadTipo,
    entidadId,
    subidoPor: req.usuario?.id,
    archivo: req.file,
  });
  res.status(201).json({ data });
});

const descargar = asyncHandler(async (req, res) => {
  const { rutaAbsoluta, nombre } = await service.obtenerRuta(req.params.id);
  res.download(rutaAbsoluta, nombre);
});

const eliminar = asyncHandler(async (req, res) => {
  await service.eliminar(req.params.id);
  res.status(204).send();
});

module.exports = { listar, subir, descargar, eliminar };
