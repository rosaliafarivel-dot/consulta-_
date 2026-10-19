const ApiError = require('../utils/api-error');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }

  console.error(err);
  return res.status(500).json({ error: { code: 'internal_error', message: 'Error interno del servidor' } });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` } });
}

module.exports = { errorHandler, notFoundHandler };
