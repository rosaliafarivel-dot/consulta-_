const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./trabajo-social.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar() });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const { cst_persona_id, cst_establecimiento_id, cst_motivo, cst_tipo_vulnerabilidad, cst_trabajador_social } = req.body || {};
  if (!cst_persona_id || !cst_establecimiento_id || !cst_motivo || !cst_tipo_vulnerabilidad || !cst_trabajador_social) {
    throw new ApiError(400, 'datos_invalidos', 'cst_persona_id, cst_establecimiento_id, cst_motivo, cst_tipo_vulnerabilidad y cst_trabajador_social son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizarEstado = asyncHandler(async (req, res) => {
  const { estado } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarEstado(req.params.id, estado);
  res.json({ data });
});

const agregarSeguimiento = asyncHandler(async (req, res) => {
  const { nota, trabajadorSocial } = req.body || {};
  if (!nota || !trabajadorSocial) {
    throw new ApiError(400, 'datos_invalidos', 'nota y trabajadorSocial son requeridos');
  }
  const data = await service.agregarSeguimiento(req.params.id, { nota, trabajadorSocial });
  res.status(201).json({ data });
});

const crearDerivacion = asyncHandler(async (req, res) => {
  const { institucion, motivo } = req.body || {};
  if (!institucion || !motivo) {
    throw new ApiError(400, 'datos_invalidos', 'institucion y motivo son requeridos');
  }
  const data = await service.crearDerivacion(req.params.id, { institucion, motivo });
  res.status(201).json({ data });
});

const actualizarDerivacion = asyncHandler(async (req, res) => {
  const { estado } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarDerivacion(req.params.id, estado);
  res.json({ data });
});

module.exports = { listar, obtener, crear, actualizarEstado, agregarSeguimiento, crearDerivacion, actualizarDerivacion };
