jest.mock('./ufv.service', () => ({ consultarRango: jest.fn() }));
const Ufv = require('./ufv.service');
const { previsualizar } = require('./liquidacion-portal.service');
const nomina = { totales: { totalConsolidadoAporte: 1000, totalGanadoGlobal: 10000 } };
const payload = { gestion: 2026, mes: 8, fechaPago: '2026-10-03' };
const registro = (fecha, valor) => ({ fecha, valor, fuente: 'Banco Central de Bolivia', url: 'https://www.bcb.gob.bo/', verificadoEn: '2026-10-01T00:00:00Z' });
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-02T12:00:00Z'));
  Ufv.consultarRango.mockResolvedValue({ registros: [registro('2026-09-30', 3.35141), registro('2026-10-01', 3.352), registro('2026-10-02', 3.353)], ultimaFechaDisponible: '2026-10-02' });
});
afterEach(() => jest.useRealTimers());
test('fecha futura con UFV publicada: gráfico y resultado coinciden exactamente', async () => {
  const r = await previsualizar(payload, nomina);
  expect(r.resultado).not.toBeNull();
  expect(r.puntos.at(-1)).toMatchObject(r.resultado);
  expect(r.puntos.at(-1).ufv.fecha).toBe('2026-10-02');
  expect(r.ufvHoy.valor).toBe(3.353);
});
test('fecha futura no publicada bloquea el total y conserva la historia verificada', async () => {
  const r = await previsualizar({ ...payload, fechaPago: '2026-10-10' }, nomina);
  expect(r.resultado).toBeNull();
  expect(r.faltantes).toEqual(['2026-10-09']);
  expect(r.ultimaFechaDisponible).toBe('2026-10-02');
  expect(r.puntos.at(-1).fechaPago).toBe('2026-10-03');
});
test('un hueco histórico no se rellena con el valor anterior', async () => {
  Ufv.consultarRango.mockResolvedValue({ registros: [registro('2026-09-30', 3.35141), registro('2026-10-02', 3.353)], ultimaFechaDisponible: '2026-10-02' });
  const r = await previsualizar(payload, nomina);
  expect(r.puntos.map(p => p.fechaPago)).toEqual(['2026-09-30', '2026-10-01', '2026-10-03']);
});
test('cambiar fecha recalcula días e importe con la misma fuente', async () => {
  const inicial = await previsualizar({ ...payload, fechaPago: '2026-10-01' }, nomina);
  const final = await previsualizar(payload, nomina);
  expect(inicial.resultado.diasRetrasoMora).toBe(1);
  expect(final.resultado.diasRetrasoMora).toBe(3);
  expect(final.resultado.totalLiquidacionMora).toBeGreaterThan(inicial.resultado.totalLiquidacionMora);
});
test('rechaza sobrescrituras antes de consultar al proveedor', async () => {
  Ufv.consultarRango.mockClear();
  await expect(previsualizar({ ...payload, ufvLiquidacion: 999 }, nomina)).rejects.toMatchObject({ code: 'ufv_no_editable' });
  expect(Ufv.consultarRango).not.toHaveBeenCalled();
});
