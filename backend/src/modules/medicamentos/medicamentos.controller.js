const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./medicamentos.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { mdm_codigo, mdm_nombre_comercial, mdm_principio_activo, mdm_forma_farmaceutica, mdm_via_administracion, mdm_grupo_terapeutico } = req.body || {};
  if (!mdm_codigo || !mdm_nombre_comercial || !mdm_principio_activo || !mdm_forma_farmaceutica || !mdm_via_administracion || !mdm_grupo_terapeutico) {
    throw new ApiError(400, 'datos_invalidos', 'mdm_codigo, mdm_nombre_comercial, mdm_principio_activo, mdm_forma_farmaceutica, mdm_via_administracion y mdm_grupo_terapeutico son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
