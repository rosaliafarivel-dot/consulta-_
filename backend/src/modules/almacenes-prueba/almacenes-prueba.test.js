const ExcelJS = require('exceljs');
const { permisosDe } = require('./acceso');
const { repartirLotes, leerNumero, esFecha, normalizar, Prisma } = require('./comun');
const formato = require('./formato-solicitud');
const importacion = require('./importacion.service');
const reportes = require('./reportes.service');

const D = (n) => new Prisma.Decimal(n);
const PRODUCTOS = [
  { id: 1, codigo: 'P-001', nombre: 'Guantes de nitrilo', unidad: 'Caja', partida: '34200' },
  { id: 2, codigo: 'P-002', nombre: 'Alcohol 70%', unidad: 'Litro', partida: '34200' },
];
const pedido = { referencia: 'SOL-2026-000007', area: 'Laboratorio', solicitante: 'Persona de Prueba', fecha: '2026-12-01' };
const lineas = [{ ...PRODUCTOS[0], cantidad: 3, observacion: 'urgente' }, { ...PRODUCTOS[1], cantidad: 1.5, observacion: '' }];

describe('reglas de inventario', () => {
  test('la salida toma los lotes en el orden recibido y avisa lo que falta', () => {
    const lotes = [{ id: 1, cantidad: D(4) }, { id: 2, cantidad: D(0) }, { id: 3, cantidad: D(10) }];
    const r = repartirLotes(lotes, 6);
    expect(r.partes.map((p) => [p.loteId, p.cantidad.toNumber()])).toEqual([[1, 4], [3, 2]]);
    expect(r.falta.toNumber()).toBe(0);
    expect(repartirLotes(lotes, 20).falta.toNumber()).toBe(6);
  });

  test('números con coma, fechas imposibles y códigos con signos', () => {
    expect(leerNumero('2,5', 'x').toNumber()).toBe(2.5);
    expect(() => leerNumero('-1', 'La cantidad')).toThrow(/mayor o igual a cero/);
    expect(esFecha('2026-02-30')).toBe(false);
    expect(normalizar('Ñ-01 á')).toBe('n01a');
  });
});

describe('funciones', () => {
  test('cada función ve solo lo suyo', () => {
    expect(permisosDe(false, 'solicitante', false)).toMatchObject({ verInventario: false, verSolicitudes: true, operar: false, verVencidos: false });
    expect(permisosDe(false, 'nacional', false)).toMatchObject({ verInventario: false, verSolicitudes: false, verVencidos: true, cumplir: false, disponer: true });
    expect(permisosDe(false, 'consulta', false)).toMatchObject({ verInventario: true, operar: false });
    expect(permisosDe(false, null, true)).toMatchObject({ importar: true, verInventario: false });
  });
});

describe('formato oficial en Excel', () => {
  test('lo generado se puede volver a leer y no arrastra datos de la plantilla', async () => {
    const contenido = await formato.generar({ ...pedido, items: lineas });
    expect(formato.leer(contenido, PRODUCTOS)).toEqual({
      area: 'Laboratorio', fecha: '2026-12-01',
      lineas: [{ producto_id: 1, cantidad: 3, observacion: 'urgente' }, { producto_id: 2, cantidad: 1.5, observacion: '' }],
    });
  });

  test('rechaza códigos desconocidos, cantidades entregadas y archivos que no son Excel', async () => {
    const ajeno = await formato.generar({ ...pedido, items: [{ ...lineas[0], codigo: 'ZZZ' }] });
    expect(() => formato.leer(ajeno, PRODUCTOS)).toThrow(/ZZZ/);
    const entregado = await formato.generar({ ...pedido, items: [{ ...lineas[0], cantidad_entregada: 3 }] });
    expect(() => formato.leer(entregado, PRODUCTOS)).toThrow(/CANTIDAD ENTREGADA/);
    expect(() => formato.leer(Buffer.from('hola mundo'), PRODUCTOS)).toThrow(/Excel válido/);
  });
});

test('la importación marca duplicados, existentes y filas con existencia', async () => {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await importacion.plantilla());
  libro.getWorksheet('Productos').addRows([['A1', 'Nuevo', 'u', '1', '2,5', 0, 0], ['a1', 'Repetido', 'u', '1', 0, 0, 0], ['B1', 'Existe', 'u', '1', 0, 0, 0], ['C1', 'Con stock', 'u', '1', 0, 0, 5]]);
  const filas = importacion.analizar(Buffer.from(await libro.xlsx.writeBuffer()), ['b1']);
  expect(filas.map((f) => f.error)).toEqual(['', expect.stringMatching(/duplicado/), expect.stringMatching(/ya existe/), expect.stringMatching(/entrada, lote/)]);
  expect(filas[0].precio).toBe(2.5);
});

test('los reportes salen en PDF y Excel, también vacíos', async () => {
  const columnas = [{ titulo: 'Producto', tipo: 'texto' }, { titulo: 'Valor (Bs)', tipo: 'dinero' }];
  const lleno = { tipo: 'inventario', titulo: 'Prueba', gestion: 2026, columnas, filas: Array.from({ length: 90 }, (_, i) => [`Producto ${i}`, i]), total: ['TOTAL', 4005] };
  for (const r of [lleno, { ...lleno, filas: [], total: null }]) {
    expect(reportes.aPdf(r).subarray(0, 4).toString()).toBe('%PDF');
    expect((await reportes.aExcel(r)).subarray(0, 2).toString()).toBe('PK');
  }
});
