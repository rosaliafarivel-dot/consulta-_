const asyncHandler = require('../../middleware/async-handler');
const service = require('./reportes.service');

const dashboard = asyncHandler(async (req, res) => res.json({ data: await service.dashboard(req.query) }));

const exportar = asyncHandler(async (req, res) => {
  const { nombreArchivo, contenido } = await service.exportarCsv(req.query);
  res.setHeader('Content-Type', 'text/csv; charset=UTF-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
  res.send(contenido);
});

module.exports = { dashboard, exportar };
