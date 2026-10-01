const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./ia.service');

const extraer = asyncHandler(async (req, res) => {
  const { systemPrompt, userMessage } = req.body || {};
  if (!systemPrompt || !userMessage) {
    throw new ApiError(400, 'datos_invalidos', 'systemPrompt y userMessage son requeridos');
  }
  const data = await service.extraer({ systemPrompt, userMessage });
  res.json({ data });
});

const transcribir = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'datos_invalidos', 'Falta el archivo de audio (campo "file")');
  }
  const data = await service.transcribir({
    buffer: req.file.buffer,
    filename: req.file.originalname,
    mimetype: req.file.mimetype,
    language: req.body?.language,
  });
  res.json({ data });
});

module.exports = { extraer, transcribir };
