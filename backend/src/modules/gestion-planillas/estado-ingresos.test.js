const { presentar, validar, condiciones, consultar } = require('./estado-ingresos');
const columnas = require('./estado-ingresos-columnas');
const fila = extra => ({ id: 'r1', numero: 'REC-QA', fecha: new Date('2026-11-19T02:00:00Z'), total: '100.01', liquidado: '330.03',
  declaracionId: 'd1', empresaId: 1, codigo: 'CUT-QA', periodo: '2026-09', rubro: 'SALUD',
  origen: { razonSocial: 'Empresa cambiada' }, datos: { razonSocial: 'Empresa al emitir', patronal: '730-01-0046',
    pago: { monto: '100.01', fechaPago: '2026-11-17' }, af06: { salario: '3300.30', aporte: '330.03', recargos: '0.00', trabajadores: 2, intereses: '0.00' } }, ...extra });

test('conserva la captura histórica, centavos, pago parcial y día de Bolivia', () => {
  const r = presentar(fila(), 21);
  expect(r.campos).toMatchObject({ numero: 21, empresa: 'Empresa al emitir', fechaRecibo: '2026-11-18', totalGeneral: '330.03', diferencia: '-230.02', subtotalAportes: '330.03', minSalud: null, interes: '0.00' });
  expect(r).toMatchObject({ cobrado: '100.01', saldo: '230.02', estado: 'Pago con saldo pendiente' });
});
test('sin captura no inventa componentes ni equipara datos faltantes a cero', () => {
  const r = presentar(fila({ datos: null }), 1);
  expect(r.campos).toMatchObject({ aporte: null, aporteNeto: null, salario: null, trabajadores: null, subtotalAportes: null, diferencia: null });
  expect(r.cobrado).toBe('100.01');
});
test('no confunde diferencia del depósito y saldo oficial del recibo', () => {
  const f = fila(); f.datos.pago.monto = '90.00';
  const r = presentar(f, 1);
  expect(r.saldo).toBe('230.02'); expect(r.campos.diferencia).toBe('-240.03');
});
test('rechaza fechas inexistentes, rango invertido, parámetros ajenos y tamaños arbitrarios', () => {
  for (const q of [{ desde: '2026-02-30' }, { desde: '2026-11-20', hasta: '2026-11-19' }, { tamano: 2000 }, { pagina: 0 }, { q: ['empresa'] }, { estado: 'PENDIENTE' }, { sql: 'SELECT' }]) expect(() => validar(q)).toThrow();
  expect(validar({ tamano: '30', pagina: '2' })).toMatchObject({ tamano: 30, pagina: 2, fecha: 'recibo' });
});
test('parametriza búsqueda, conserva comodines literales y limita el día en Bolivia', () => {
  const sql = condiciones(validar({ q: "empresa%_'", desde: '2026-11-19', hasta: '2026-11-19' }));
  expect(sql.text).toContain("de.tipo = 'APROBADA'"); expect(sql.text).not.toContain("empresa%_'");
  expect(sql.values).toContain("%empresa\\%\\_'%");
  expect(sql.values).toContain('2026-11-19T04:00:00.000Z');
  expect(sql.values).toContain('2026-11-20T04:00:00.000Z');
});
test('incluye las 32 columnas, exactamente 16 azules, y siete columnas compactas', () => {
  expect(columnas.length).toBe(33); expect(columnas.filter(c => c.azul).length).toBe(16); expect(columnas.filter(c => c.inicial).length).toBe(7);
  for (const c of columnas.filter(c => c.clave !== 'cobrado')) expect(Object.keys(presentar(fila(), 1).campos)).toContain(c.clave);
});
test('paginación y totales son globales, sin cargar toda la consulta', async () => {
  const tx = { $queryRaw: jest.fn().mockResolvedValueOnce([{ registros: 61, cobrado: '6100.61', liquidado: '20131.83', saldo: '14031.22' }]).mockResolvedValueOnce([fila()]), empresa: { findMany: jest.fn().mockResolvedValue([]) } };
  const r = await consultar(tx, validar({ tamano: '30', pagina: '99' }));
  expect(r).toMatchObject({ pagina: 3, paginas: 3, total: 61, resumen: { cobrado: '6100.61' } });
  expect(tx.$queryRaw.mock.calls[1][0].values.slice(-2)).toEqual([30, 60]);
});
test('reporte extenso informa límite sin truncar y PDF de detalle incluye todas sus páginas', async () => {
  const tx = { $queryRaw: jest.fn().mockResolvedValue([{ registros: 5001 }]) };
  await expect(consultar(tx, validar({}), true)).rejects.toMatchObject({ status: 422 });
  const { PDFDocument } = require('pdf-lib');
  const reporte = require('./estado-ingresos-pdf');
  const contenido = await reporte.generar({ filtros: { formato: 'detalle', fecha: 'recibo' }, consultadoEn: '2026-11-19T12:00:00Z', total: 70, resumen: { cobrado: '7000.70', liquidado: '23102.10', saldo: '16101.40' }, registros: Array.from({ length: 70 }, (_, i) => presentar(fila(), i + 1)) });
  const pdf = await PDFDocument.load(contenido);
  expect(pdf.getPageCount()).toBeGreaterThan(1); expect(pdf.getPage(0).getSize()).toEqual({ width: reporte.PAGINA[0], height: reporte.PAGINA[1] });
});
test('formato imprimible conserva los 32 encabezados y su orden original, sin añadir Cobrado como columna', () => {
  const formato = require('./estado-ingresos-formato.json');
  expect(formato.columnas.map(c => c.clave)).toEqual(columnas.filter(c => c.clave !== 'cobrado').map(c => c.clave));
  expect(formato.columnas).toHaveLength(32);
  expect(formato.columnas[0]).toMatchObject({ letra: 'B', encabezado: 'Nº' });
  expect(formato.columnas[31]).toMatchObject({ letra: 'AG', encabezado: 'DIFERENCIAS CON EL DEPOSITO: SI ES (-)  CARGO AL CAJERO - SI ES (+) OTROS INGRESOS' });
  expect(formato.grupoAportes).toBe('APORTES POR CONTRIBUCIONES A LA SEGURIDAD SOCIAL');
});
test('totales impresos no esconden componentes faltantes y conservan centavos', () => {
  const { totales } = require('./estado-ingresos-pdf');
  const uno = presentar(fila(), 1), dos = presentar(fila(), 2);
  expect(totales([uno, dos])).toMatchObject({ totalGeneral: '660.06', deposito: '200.02', minSalud: null, trabajadores: '4' });
  dos.campos.deposito = null;
  expect(totales([uno, dos]).deposito).toBeNull();
});
