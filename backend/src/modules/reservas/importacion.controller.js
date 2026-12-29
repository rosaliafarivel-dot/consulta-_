const asyncHandler = require('../../middleware/async-handler');
const { exigirSede } = require('../fichaje/fichaje.acceso');
const service = require('./importacion.service');

const descargarPlantillaMedicosConsultorios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const raw = await service.generarPlantillaMedicosConsultorios(sedeId);
  const { buffer, esXlsm } = await service.inyectarMacroSiExiste(raw);
  const ext = esXlsm ? 'xlsm' : 'xlsx';
  const mime = esXlsm
    ? 'application/vnd.ms-excel.sheet.macroEnabled.12'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="Plantilla_Medicos_Consultorios.${ext}"`);
  res.send(buffer);
});

const descargarPlantillaHorarios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const raw = await service.generarPlantillaHorarios(sedeId);
  const { buffer, esXlsm } = await service.inyectarMacroSiExiste(raw);
  const ext = esXlsm ? 'xlsm' : 'xlsx';
  const mime = esXlsm
    ? 'application/vnd.ms-excel.sheet.macroEnabled.12'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="Plantilla_Horarios_Medicos_Consultorios.${ext}"`);
  res.send(buffer);
});

const validarMedicosConsultorios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const data = await service.procesarMedicosConsultorios(req.file?.buffer, { dryRun: true, sedeId });
  res.json({ data });
});

const importarMedicosConsultorios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const data = await service.procesarMedicosConsultorios(req.file?.buffer, { dryRun: false, sedeId });
  res.json({ data });
});

const validarHorarios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const data = await service.procesarHorarios(req.file?.buffer, { dryRun: true, sedeId });
  res.json({ data });
});

const importarHorarios = asyncHandler(async (req, res) => {
  const sedeId = exigirSede(req);
  const data = await service.procesarHorarios(req.file?.buffer, { dryRun: false, sedeId });
  res.json({ data });
});

module.exports = {
  descargarPlantillaMedicosConsultorios,
  descargarPlantillaHorarios,
  validarMedicosConsultorios,
  importarMedicosConsultorios,
  validarHorarios,
  importarHorarios,
};
