const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const { requiereRepresentanteLegal } = require('../../utils/empresa');
const service = require('./empresas.service');

/** ¿El cliente mandó este campo en blanco a propósito? No es lo mismo que no mandarlo. */
const vieneEnBlanco = (v) => v !== undefined && String(v ?? '').trim() === '';

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const {
    mpr_razon_social, mpr_nit, mpr_direccion, mpr_telefono, mpr_sector,
    mpr_fecha_emision_licencia, mpr_tipo_empleador, mpr_representante_legal,
  } = req.body || {};

  if (!mpr_razon_social || !mpr_nit || !mpr_direccion || !mpr_telefono || !mpr_sector) {
    throw new ApiError(400, 'datos_invalidos', 'mpr_razon_social, mpr_nit, mpr_direccion, mpr_telefono y mpr_sector son requeridos');
  }
  if (!mpr_fecha_emision_licencia || !String(mpr_fecha_emision_licencia).trim()) {
    throw new ApiError(400, 'datos_invalidos', 'La fecha de emisión de la licencia de funcionamiento es requerida');
  }
  // El representante legal sólo se exige a las personas jurídicas.
  if (requiereRepresentanteLegal(mpr_tipo_empleador) && !String(mpr_representante_legal ?? '').trim()) {
    throw new ApiError(400, 'datos_invalidos', 'El representante legal es requerido para este tipo de empleador');
  }

  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const cuerpo = req.body || {};

  // En una edición no se exigen los datos nuevos, porque el padrón anterior a
  // la regla no los tiene y bloquearía cualquier corrección. Lo que sí se
  // impide es **borrar** un dato que la empresa está obligada a tener.
  if (vieneEnBlanco(cuerpo.mpr_fecha_emision_licencia)) {
    throw new ApiError(400, 'datos_invalidos', 'La fecha de emisión de la licencia de funcionamiento no puede quedar vacía');
  }
  // Vaciar el representante lo controla el service: sólo él sabe el tipo de
  // empleador guardado cuando la petición no lo manda.

  const data = await service.actualizar(req.params.id, cuerpo);
  res.json({ data });
});

const obtener = asyncHandler(async (req, res) => res.json({ data: await service.obtener(req.params.id) }));
module.exports = { listar, obtener, crear, actualizar };
