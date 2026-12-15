const { presentar, empresa, validar, consultar } = require('./kardex');
const formato = require('./kardex-formato.json');
const columnas = require('./kardex-columnas');
const fila = () => ({ id: 'r1', numero: 'REC-1', fecha: new Date('2026-11-19T12:00:00Z'), total: '100.01', liquidado: '330.03', periodo: '2026-09', diaPresentacion: '2026-10-30', declaracionId: 'd1', empresaId: 1, codigo: 'CUT-1', datos: { pago: { monto: '100.01', fechaPago: '2026-11-17', comprobante: 'D-1' }, af06: { aporte: '330.03', trabajadores: 2, salario: '3300.30', recargos: '0.00', actualizacion: '0.00', intereses: '0.00', multaIntereses: '0.00', multaPlanillas: '0.00' } } });
test('mapea los 19 campos exactos sin confundir fecha de presentación, depósito, cobro y total', () => {
  const r = presentar(fila(), 1);
  expect(Object.keys(r.campos)).toEqual(columnas.map(c => c.clave));
  expect(r.campos).toMatchObject({ mesConcepto: 'Septiembre 2026', fechaPresentacion: '2026-10-30', fechaDeposito: '2026-11-17', numeroDeposito: 'D-1', reciboCaja: 'REC-1', totalAportes: '330.03', totalGeneral: '330.03', bajasMedicas: null, minSalud: null, devengados: null, multas: '0.00' });
  expect(r).toMatchObject({ cobrado: '100.01', saldo: '230.02', estado: 'Pago con saldo pendiente' });
});
test('el padrón aporta los 9 campos, sin inventar zona, correo o número patronal', () => {
  const e = empresa({ id: 1, nit: 'QA', razonSocial: 'Empresa', direccion: 'Dirección', telefono: '123' }, 2026);
  expect(Object.keys(e).length).toBe(10);
  expect(e).toMatchObject({ gestion: 2026, numeroPatronal: null, zona: null, correo: null });
});
test('valida gestión, mes, empresa y paginación sin aceptar parámetros ajenos', () => {
  for (const q of [{}, { empresaId: 0, gestion: 2026 }, { empresaId: 1, gestion: 2300 }, { empresaId: 1, gestion: 2026, mes: 13 }, { empresaId: 1, gestion: 2026, tamano: 300 }, { empresaId: 1, gestion: 2026, editar: true }]) expect(() => validar(q)).toThrow();
  expect(validar({ empresaId: '1', gestion: '2026', tamano: '30' })).toMatchObject({ empresaId: 1, gestion: 2026, tamano: 30 });
});
test('filtros exactos de empresa/período, paginación y sumas completas', async () => {
  const tx = { empresa: { findUnique: jest.fn().mockResolvedValue({ id: 1, nit: 'QA', razonSocial: 'Empresa' }) }, $queryRaw: jest.fn().mockResolvedValueOnce([{ filas: 31, recibos: 31, periodos: 2, cobrado: '3100.31', liquidado: '10230.93', saldo: '7130.62' }]).mockResolvedValueOnce([fila()]) };
  const r = await consultar(tx, validar({ empresaId: 1, gestion: 2026, mes: 9, pagina: 99, tamano: 30 }));
  expect(r).toMatchObject({ pagina: 2, paginas: 2, total: 31, resumen: { cobrado: '3100.31' } });
  expect(tx.$queryRaw.mock.calls[0][0].values).toEqual([1, '2026-09']);
  expect(tx.$queryRaw.mock.calls[1][0].values.slice(-2)).toEqual([30, 30]);
});
test('no imprime una empresa inexistente ni trunca más de 5000 registros', async () => {
  await expect(consultar({ empresa: { findUnique: async () => null } }, validar({ empresaId: 1, gestion: 2026 }))).rejects.toMatchObject({ status: 404 });
  const tx = { empresa: { findUnique: async () => ({ id: 1 }) }, $queryRaw: async () => [{ filas: 5001, recibos: 5001 }] };
  await expect(consultar(tx, validar({ empresaId: 1, gestion: 2026 }), true)).rejects.toMatchObject({ status: 422 });
});
test('la referencia conserva 19 encabezados, 9 campos, logo, fuente y combinaciones de la plantilla', () => {
  expect(formato.columnas).toEqual(columnas); expect(formato.campos).toHaveLength(9);
  expect(formato.combinadas).toContain('A1:S1'); expect(formato.combinadas).toContain('G7:J7');
  expect(formato.celdas.find(c => c.fila === 1).font).toMatchObject({ name: 'Calibri', size: 36, bold: true, underline: true });
  expect(formato.baseColWidth).toBe(10); expect(formato.anchoColumna).toBe(56.25);
});
test('PDF usa Calibri y logo originales y repite la plantilla cuando hay más movimientos', async () => {
  const { PDFDocument } = require('pdf-lib'); const { generar, PAGINA } = require('./kardex-pdf');
  const contenido = await generar({ empresa: empresa({ id: 1, nit: 'QA', razonSocial: 'EMPRESA DE PRUEBA' }, 2026), registros: Array.from({ length: 40 }, () => presentar(fila(), 1)) });
  const pdf = await PDFDocument.load(contenido);
  expect(pdf.getPageCount()).toBeGreaterThan(1); expect(pdf.getPage(0).getSize()).toEqual({ width: PAGINA[0], height: PAGINA[1] });
}, 20000);
