const ExcelJS = require('exceljs');
const { conciliar } = require('./conciliacion');
const { generarExcel, leerArchivo } = require('./excel');
const { consultarPadron } = require('./afiliaciones');

const datos = { tipoDocumento: 'CI', numeroDocumento: '000119', complemento: '1A',
  nombres: 'María', primerApellido: 'González', segundoApellido: 'Peña', diasPagados: 30, haberBasico: 3500 };
const fila = (id, cambios = {}) => ({ id, hoja: 'QA', fila: 2, celdas: { primerApellido: 'E2' }, datos: { ...datos, ...cambios }, invalidas: [] });
const afiliado = (id, cambios = {}) => ({ id, verificada: true, identidad: { ...datos, ...cambios } });

test('concilia ambas direcciones, conserva el complemento y tolera solo diferencias de presentación', () => {
  const padron = [afiliado('a'), afiliado('b', { complemento: '2B' })];
  const resultado = conciliar([
    fila('1', { nombres: '  MARIA ', primerApellido: 'gonzalez', segundoApellido: 'peña' }),
    fila('2', { complemento: '2B', primerApellido: 'Gonzales' }),
  ], padron);
  expect(resultado.validadas).toEqual(['1']);
  expect(resultado.pendientes).toMatchObject([{ codigo: 'POSIBLE_ERROR_ESCRITURA', celda: 'E2' }]);
  expect(resultado.estado).toBe('OBSERVADA');
  const omision = conciliar([fila('1')], padron);
  expect(omision.pendientes).toMatchObject([{ codigo: 'OMITIDA', registroId: 'b' }]);
  expect(omision.subsanables.b.campos).toContain('haberBasico');
  expect(omision.subsanables.b.campos).not.toContain('numeroDocumento');
});

test('bloquea identidad ambigua, duplicados, números de Excel e importes inválidos', () => {
  const padron = [afiliado('a'), afiliado('b')];
  const resultado = conciliar([fila('1'), fila('2'), fila('3', { numeroDocumento: 119, haberBasico: -1 })], padron);
  expect(resultado.validadas).toEqual([]);
  expect(resultado.pendientes.map(o => o.codigo)).toEqual(expect.arrayContaining([
    'IDENTIDAD_AMBIGUA', 'DUPLICADO', 'DOCUMENTO', 'SALARIO_INVALIDO', 'PADRON_NO_VERIFICABLE',
  ]));
  expect(resultado.pendientes.find(o => o.codigo === 'PADRON_NO_VERIFICABLE').nombre).toBe('');
});

test('cuando no hay coincidencia empresarial no revela información oficial', () => {
  const resultado = conciliar([fila('1')], []);
  expect(resultado.pendientes).toMatchObject([{
    codigo: 'SIN_AFILIACION_VALIDA', detalle: 'No se encontró una afiliación válida para esta empresa y período', oficial: null,
  }]);
});

test('consulta por empresa y solape histórico, y distingue las bajas sin fecha verificable', async () => {
  const fechaInicio = new Date('2025-02-01');
  const fechaFin = new Date('2025-02-15');
  const findMany = jest.fn().mockResolvedValue([
    { id: 1, estado: 'DESAFILIADA', numeroPatronal: '900-01-0001', fechaInicio, fechaFin, persona: { id: 1, ...datos } },
    { id: 2, estado: 'INACTIVA', numeroPatronal: '900-01-0001', fechaInicio, fechaFin: null, persona: { id: 2, ...datos } },
    { id: 3, estado: 'ACTIVA', numeroPatronal: '900-01-0002', fechaInicio, fechaFin: null, persona: { id: 3, ...datos } },
  ]);
  const padron = await consultarPadron({ afiliacion: { findMany } }, { empresaId: 1, numeroPatronal: '900-01-0001' }, '2025-02');
  expect(findMany.mock.calls[0][0].where).toMatchObject({
    empleadorId: 1, fechaInicio: { lte: new Date('2025-02-28') }, OR: [{ fechaFin: null }, { fechaFin: { gte: fechaInicio } }],
  });
  expect(padron.map(a => a.verificada)).toEqual([true, false, false]);
});

test('el lector mantiene el documento literal y registra fórmulas como celdas inválidas', async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await generarExcel());
  const hoja = workbook.worksheets[0];
  hoja.addRow(['CI', '000119', '1A', 'María', 'González', 'Peña', 30, { formula: '100+10', result: 110 }]);
  const archivo = { originalname: 'prueba.xlsx', buffer: Buffer.from(await workbook.xlsx.writeBuffer()) };
  const filas = await leerArchivo(archivo);
  expect(filas).toMatchObject([{ fila: 2, datos: { numeroDocumento: '000119', haberBasico: null }, invalidas: ['haberBasico'] }]);
  await expect(leerArchivo({ ...archivo, buffer: Buffer.from('contenido corrupto') })).rejects.toMatchObject({ code: 'xlsx_invalido' });
});
