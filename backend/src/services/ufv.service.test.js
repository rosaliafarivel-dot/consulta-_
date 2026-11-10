jest.mock('../config/prisma-client', () => ({ cotizacionUfv: { findMany: jest.fn(), findFirst: jest.fn(), upsert: jest.fn() }, $transaction: jest.fn() }));
const prisma = require('../config/prisma-client');
const service = require('./ufv.service');
const XLSX = require('xlsx');
const fetchOriginal = global.fetch;
beforeEach(() => {
  prisma.cotizacionUfv.findMany.mockReset();
  prisma.cotizacionUfv.findFirst.mockReset();
  prisma.cotizacionUfv.upsert.mockReset();
  global.fetch = jest.fn().mockRejectedValue(new Error('Sin red'));
});
afterAll(() => { global.fetch = fetchOriginal; });
test('falla de red o fecha ausente nunca produce una UFV aproximada', async () => {
  prisma.cotizacionUfv.findMany.mockResolvedValue([]);
  prisma.cotizacionUfv.findFirst.mockResolvedValue({ fecha: new Date('2026-10-02') });
  await expect(service.obtenerUfv('2026-10-10')).rejects.toMatchObject({ code: 'ufv_no_disponible' });
  expect(prisma.cotizacionUfv.upsert).not.toHaveBeenCalled();
  expect(prisma.cotizacionUfv.findMany.mock.calls[0][0].where.fuente.startsWith).toContain('BCB_VERIFICADO:https://www.bcb.gob.bo/');
});
test('consulta exacta reutiliza datos verificados aun sin conexión', async () => {
  prisma.cotizacionUfv.findMany.mockResolvedValue([{ fecha: new Date('2026-11-10'), valor: 3.37151, fuente: 'BCB_VERIFICADO:https://www.bcb.gob.bo/librerias/indicadores/ufv/anualxls.php?gestion=2026' }]);
  prisma.cotizacionUfv.findFirst.mockResolvedValue({ fecha: new Date('2026-11-10') });
  await expect(service.obtenerUfv('2026-11-10')).resolves.toBe(3.37151);
  expect(global.fetch).not.toHaveBeenCalled();
});
test('extrae fecha y cinco decimales de la tabla mensual', () => {
  const r = service.parsearMensual('<table><tr><td>11 de Noviembre 2026</td><td>3,37215</td></tr><tr><td>12 de Noviembre 2026</td><td></td></tr></table>');
  expect(r).toHaveLength(1);
  expect(r[0]).toMatchObject({ fecha: new Date('2026-11-11'), valor: 3.37215 });
});
test('tabla anual conserva celdas vacías sin fabricar fechas futuras', () => {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([
    ['', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
    [1, '3,04717', '', '', '', '', '', '', '', '', '', '', ''],
  ]), 'UFV');
  const r = service.parsearAnual(XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }), 2026);
  expect(r).toHaveLength(1);
  expect(r[0].valor).toBe(3.04717);
});
