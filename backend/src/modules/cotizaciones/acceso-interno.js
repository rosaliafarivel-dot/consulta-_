const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const { listarModulos } = require('../modulos/modulos.service');

const verificarModulo = asyncHandler(async (req, res, next) => {
  const { id, rolId } = req.usuario;
  const modulos = rolId ? await listarModulos({ rolId, usuarioId: id }) : [];
  if (!modulos.some(m => m.mdl_ruta === '/cotizaciones')) {
    throw new ApiError(403, 'sin_acceso_cotizaciones', 'No tiene acceso a Cotizaciones y Mora.');
  }
  req.accesoCotizaciones = true;
  next();
});

module.exports = { autenticarCotizaciones: [authJwt, verificarModulo], requireRole };
