jest.mock('../../config/prisma-client', () => ({ ausencia: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() }, medico: { findUnique: jest.fn() } }));
const prisma = require('../../config/prisma-client');
const service = require('./ausencias.service');
const original = { id: 1, medicoId: 5, fechaDesde: new Date('2026-11-17'), fechaHasta: new Date('2026-11-19'), tipo: 'enfermedad', motivo: 'Gripe' };
beforeEach(() => {
  jest.resetAllMocks(); prisma.ausencia.findUnique.mockResolvedValue(original);
  prisma.medico.findUnique.mockResolvedValue({ id: 5 });
  prisma.ausencia.update.mockImplementation(async ({ data }) => ({ ...original, ...data }));
});
test('no permite cambiar el médico ni la fecha inicial por API', async () => {
  for (const datos of [{ aus_medico_id: 6 }, { aus_fecha_desde: '2026-11-18' }]) {
    await expect(service.actualizar(1, datos)).rejects.toMatchObject({ status: 400, code: 'campo_no_editable' });
  }
  expect(prisma.ausencia.update).not.toHaveBeenCalled();
});
test('permite corregir fecha final, tipo y motivo, conservando los campos inmutables', async () => {
  const r = await service.actualizar(1, { aus_fecha_hasta: '2026-11-20', aus_tipo: 'permiso', aus_motivo: 'Corrección' });
  expect(r).toMatchObject({ aus_medico_id: 5, aus_fecha_desde: '2026-11-17', aus_fecha_hasta: '2026-11-20', aus_tipo: 'permiso' });
});
test('rechaza rangos invertidos y fechas inexistentes antes de escribir', async () => {
  for (const fin of ['2026-11-16', '2026-02-30']) await expect(service.actualizar(1, { aus_fecha_hasta: fin })).rejects.toMatchObject({ status: 400 });
  expect(prisma.ausencia.update).not.toHaveBeenCalled();
});
