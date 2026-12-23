'use strict';

const { Router } = require('express');
const multer = require('multer');
const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');
const { MAX_BYTES } = require('./excel');
const { CATALOGOS, ENCABEZADOS_EXACTOS } = require('./catalogos');
const servicio = require('./service');

const router = Router();

const subirArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
}).single('archivo');

function manejarSubida(req, res, next) {
  subirArchivo(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(413, 'archivo_demasiado_grande', 'El archivo supera el límite máximo permitido de 5 MB.'));
    }
    return next(new ApiError(422, 'carga_xlsx_invalida', 'Envíe un único archivo .xlsx válido.'));
  });
}

// Estado de carga inicial para el empleador autenticado (PRIVADO y PÚBLICO)
router.get('/estado', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const estado = await servicio.obtenerEstado(req.portal.empresaId);
  res.json({
    data: {
      ...estado,
      catalogos: CATALOGOS,
      encabezados: ENCABEZADOS_EXACTOS,
    },
  });
}));

// Descarga de plantilla oficial Plantilla_Planilla_Afiliacion_INTEGRA.xlsx
router.get('/plantilla', asyncHandler(async (req, res) => {
  const buffer = await servicio.generarPlantillaParaEmpresa(req.portal.empresaId);
  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="Plantilla_Planilla_Afiliacion_INTEGRA.xlsx"',
    'Cache-Control': 'private, no-store',
  });
  res.send(Buffer.from(buffer));
}));

// Previsualizar Excel (.xlsx) sin escribir en BD
router.post('/previsualizar', manejarSubida, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const file = req.file;
  if (!file) {
    throw new ApiError(422, 'archivo_requerido', 'Seleccione un archivo .xlsx antes de previsualizar.');
  }
  if (!/\.xlsx$/i.test(file.originalname || '')) {
    throw new ApiError(422, 'extension_invalida', 'Solo se admiten archivos con extensión .xlsx.');
  }
  const data = await servicio.previsualizar(req.portal, file.buffer, file.originalname);
  res.json({ data });
}));

// Re-validar y pre-verificar existencia en INTEGRA tras ediciones inline
router.post('/preverificar', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const data = await servicio.preverificarFilas(req.portal, req.body?.filas);
  res.json({ data });
}));

// Confirmación transaccional definitiva (única vez por empleador)
router.post('/confirmar', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const data = await servicio.confirmar(req.portal, req.body || {});
  res.status(201).json({ data });
}));

module.exports = router;
