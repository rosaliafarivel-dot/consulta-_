const ApiError = require('../utils/api-error');
const { MulterError } = require('multer');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.detalles && { detalles: err.detalles }) } });
  }

  // Errores de entrada conocidos no son fallos internos. No registrar cuerpos
  // malformados: pueden incluir contraseñas o datos de una planilla.
  if (err.type === 'entity.parse.failed' && err.status === 400) {
    return res.status(400).json({ error: { code: 'json_invalido', message: 'El contenido JSON de la solicitud no es válido.' } });
  }
  if (err.type === 'entity.too.large' && err.status === 413) {
    return res.status(413).json({ error: { code: 'solicitud_demasiado_grande', message: 'La solicitud supera el tamaño permitido.' } });
  }
  if (err instanceof MulterError) {
    const grande = err.code === 'LIMIT_FILE_SIZE';
    return res.status(grande ? 413 : 400).json({ error: {
      code: grande ? 'archivo_demasiado_grande' : 'archivo_invalido',
      message: grande ? 'El archivo supera el tamaño permitido.' : 'Revise los archivos y los campos de la carga.'
    } });
  }

  console.error(err);
  return res.status(500).json({ error: { code: 'internal_error', message: 'Error interno del servidor' } });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` } });
}

module.exports = { errorHandler, notFoundHandler };
