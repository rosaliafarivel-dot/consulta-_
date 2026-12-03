const multer = require('multer');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./personas-foto.service');

// En memoria: pesa pocas decenas de KB y se guarda en la base, no en disco.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: service.MAX_BYTES, files: 1 } });

/** multer lanza sus propios errores; sin esta traducción el manejador global los vería como 500. */
const recibirFoto = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'foto_muy_grande', 'La foto pesa más de 2 MB'));
    return next(new ApiError(400, 'foto_invalida', 'No se pudo leer el archivo de la foto'));
  });
};

const obtener = asyncHandler(async (req, res) => {
  const foto = await service.obtener(req.params.id).catch(error => {
    if (error.code === 'sin_foto') return null;
    throw error;
  });
  if (!foto) return res.set('Cache-Control', 'private, no-store').status(204).end();
  const { mime, datos, actualizadoEn } = foto;
  res.set({
    'Content-Type': mime,
    'Content-Length': datos.length,
    // Es la cara de una persona: nada de cachés compartidas, y se revalida siempre.
    'Cache-Control': 'private, no-cache',
    ETag: `"${actualizadoEn.getTime()}"`,
    // Evita que un navegador intente interpretarla como otra cosa.
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(datos);
});

const guardar = asyncHandler(async (req, res) => {
  res.json({ data: await service.guardar(req, req.params.id, req.file?.buffer) });
});

const eliminar = asyncHandler(async (req, res) => {
  res.json({ data: await service.eliminar(req, req.params.id) });
});

module.exports = { recibirFoto, obtener, guardar, eliminar };
