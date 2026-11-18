const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const authService = require('./auth.service');

const login = asyncHandler(async (req, res) => {
  const { usuario, contrasena, establecimientoId } = req.body || {};
  if (!usuario || !contrasena) {
    throw new ApiError(400, 'datos_invalidos', 'usuario y contrasena son requeridos');
  }
  const resultado = await authService.iniciarSesion({ usuario, contrasena, establecimientoId });
  res.json({ data: resultado });
});

const logout = asyncHandler(async (req, res) => {
  // El JWT es stateless: el cliente simplemente descarta el token.
  res.json({ data: { ok: true } });
});

const me = asyncHandler(async (req, res) => {
  const resultado = await authService.obtenerUsuarioActual(req.usuario.id);
  res.json({ data: resultado });
});

module.exports = { login, logout, me };
