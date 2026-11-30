const ApiError = require('../utils/api-error');
const { esClavePrimaria } = require('../utils/conflicto-unico');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({ error: { code: 'registro_no_encontrado', message: 'El registro no existe en la sede de la sesión' } });
  }
  if (err?.code === 'P2002' && esClavePrimaria(err)) {
    return res.status(409).json({ error: { code: 'secuencia_desactualizada', message: 'El contador de identificadores de la base está desactualizado. El administrador debe ejecutar la reparación de secuencias; no es un documento ni horario duplicado.' } });
  }
  if (err?.code === 'P2002') {
    return res.status(409).json({ error: { code: 'registro_duplicado', message: 'Ya existe un registro con esos identificadores. No se puede sobrescribir desde esta sede.' } });
  }

  console.error(err);
  return res.status(500).json({ error: { code: 'internal_error', message: 'Error interno del servidor' } });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` } });
}

module.exports = { errorHandler, notFoundHandler };
