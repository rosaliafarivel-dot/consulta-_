const ExcelJS = require('exceljs');
const { conciliar } = require('./conciliacion');
const { leerArchivo, leerArchivoDetallado } = require('./excel');
const { generarExcelSigep, enmascararCuentaBancaria } = require('./sigep');
const { trabajadoresDe } = require('./convalidacion');
const { calcularLiquidacionNominaDigital } = require('../cotizaciones/cotizaciones.service');

const FUNCIONARIOS_SINTETICOS = [
  {
    id: 'af-1',
    tipoPersonal: 'PERMANENTE',
    identidad: { tipoDocumento: 'CI', numeroDocumento: '9100001', complemento: '', nombres: 'Elena', primerApellido: 'Mendoza', segundoApellido: 'Quispe', nacionalidad: 'BO', fechaNacimiento: new Date('1985-03-14') },
    cargo: 'ANALISTA FINANCIERO',
    itemBaja: '10101',
    cuenta: '10000099001122',
    hb: 7709,
    bAnt: 2244,
    oIng: 0,
    rcIva: 0,
    afp: 1265.04,
    oDesc: 0,
  },
  {
    id: 'af-2',
    tipoPersonal: 'PERMANENTE',
    identidad: { tipoDocumento: 'CI', numeroDocumento: '9100002', complemento: '1A', nombres: 'Marco Antonio', primerApellido: 'Rojas', segundoApellido: 'Vega', nacionalidad: 'BO', fechaNacimiento: new Date('1988-07-22') },
    cargo: 'ESPECIALISTA CLINICO',
    itemBaja: '10102',
    cuenta: '10000099003344',
    hb: 8820,
    bAnt: 1188,
    oIng: 1764,
    rcIva: 0,
    afp: 1496.22,
    oDesc: 0,
  },
  {
    id: 'af-3',
    tipoPersonal: 'PERMANENTE',
    identidad: { tipoDocumento: 'CI', numeroDocumento: '9100003', complemento: '', nombres: 'Lucia', primerApellido: 'Paredes', segundoApellido: 'Choque', nacionalidad: 'BO', fechaNacimiento: new Date('1994-11-05') },
    cargo: 'TECNICA DE ENFERMERIA',
    itemBaja: '10103',
    cuenta: '10000099005566',
    hb: 6383,
    bAnt: 0,
    oIng: 0,
    rcIva: 0,
    afp: 811.29,
    oDesc: 0,
  },
];

async function construirLibroSigepSintetico({
  nombreHoja = 'Planilla de Sueldos',
  filaInicio = 1,
  mesTexto = 'Septiembre',
  gestion = 2026,
  tipoPlanilla = 'Extraordinaria',
  estado = 'FIRMADO',
  filas = FUNCIONARIOS_SINTETICOS,
  cabecerasAbreviadas = false,
  totalesAlterados = null,
  totalFuncionariosOverride = null,
  formulasSinResultado = true,
  incluirTotalProgramatico = true,
} = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(nombreHoja);

  const offset = filaInicio - 1;
  ws.mergeCells(1 + offset, 1, 1 + offset, 17);
  ws.getCell(1 + offset, 1).value = 'ENTIDAD PUBLICA DE PRUEBA QA';
  ws.mergeCells(2 + offset, 1, 2 + offset, 17);
  ws.getCell(2 + offset, 1).value = 'PLANILLA MENSUAL DE SUELDOS - URH ADMINISTRACION CENTRAL QA';
  ws.mergeCells(3 + offset, 1, 3 + offset, 17);
  ws.getCell(3 + offset, 1).value = `Mes: ${mesTexto} | Gestión: ${gestion} | Planilla N°: 471.0 | Tipo: ${tipoPlanilla} | Estado: ${estado}`;

  ws.mergeCells(5 + offset, 1, 5 + offset, 2); ws.getCell(5 + offset, 1).value = 'Entidades:';
  ws.mergeCells(5 + offset, 3, 5 + offset, 4); ws.getCell(5 + offset, 3).value = 'Desde: 99 / Hasta: 99';
  ws.mergeCells(5 + offset, 5, 5 + offset, 6); ws.getCell(5 + offset, 5).value = 'Periodo de Pago:';
  ws.mergeCells(5 + offset, 7, 5 + offset, 9); ws.getCell(5 + offset, 7).value = 'Del 01/09/2026 Al 30/09/2026';
  ws.mergeCells(5 + offset, 10, 5 + offset, 11); ws.getCell(5 + offset, 10).value = 'Modalidad:';
  ws.mergeCells(5 + offset, 12, 5 + offset, 13); ws.getCell(5 + offset, 12).value = 'PERSONAL DE PLANTA';

  ws.mergeCells(7 + offset, 1, 7 + offset, 2); ws.getCell(7 + offset, 1).value = 'Estructura Prog.:';
  ws.mergeCells(7 + offset, 3, 7 + offset, 9); ws.getCell(7 + offset, 3).value = 'UE: 9 | Prog: 760 | Proy: 0 | Act: 2 | Fuente: 10 | Org: 111';

  const rHead = 9 + offset;
  const headers = cabecerasAbreviadas
    ? ['Nombre Completo', 'Doc. Ident.', 'Nac.', 'Fecha Nac.', 'Item / Baja', 'Días', 'Nro. Cuenta Bancaria', 'Puesto Organiz. / Función', 'Haber Básico', 'Bono Antig.', 'Otros Ingr.', 'Total Ingresos', 'RC-IVA', 'AFP', 'Otros Desc.', 'Total Desc.', 'Líquido Pagable']
    : ['Nombre Completo', 'Doc. Identificación', 'Nac.', 'Fecha de Nac.', 'Item / Baja', 'Días Trab.', 'Nro. Cuenta Bancaria', 'Puesto Organiz. / Función (Contratos)', 'Haber Básico', 'Bono Antigüedad', 'Otros Ingresos', 'Total Ingresos', 'RC-IVA', 'AFP', 'Otros Descuentos', 'Total Descuentos', 'Líquido Pagable'];
  headers.forEach((h, i) => { ws.getRow(rHead).getCell(i + 1).value = h; });

  const rDataStart = rHead + 1;
  filas.forEach((f, idx) => {
    const r = rDataStart + idx;
    const totIng = Number((f.hb + f.bAnt + f.oIng).toFixed(2));
    const totDesc = Number((f.rcIva + f.afp + f.oDesc).toFixed(2));
    const liq = Number((totIng - totDesc).toFixed(2));
    const nombreOrdenSigep = f.nombreOrdenado || [f.identidad.primerApellido, f.identidad.segundoApellido, f.identidad.nombres].filter(Boolean).join(' ').toUpperCase();
    const docTxt = f.docOverride !== undefined ? f.docOverride : [f.identidad.numeroDocumento, f.identidad.complemento].filter(Boolean).join('-');
    ws.getRow(r).values = [
      nombreOrdenSigep,
      docTxt,
      'BO',
      '14/03/1985',
      f.itemBaja,
      f.dias ?? 30,
      f.cuenta,
      f.cargo,
      f.hb,
      f.bAnt,
      f.oIng,
      formulasSinResultado ? { formula: `SUM(I${r}:K${r})` } : totIng,
      f.rcIva,
      f.afp,
      f.oDesc,
      formulasSinResultado ? { formula: `SUM(M${r}:O${r})` } : totDesc,
      formulasSinResultado ? { formula: `L${r}-P${r}` } : liq,
    ];
  });

  const rDataEnd = rDataStart + filas.length - 1;
  let rCursor = rDataEnd + 1;
  if (incluirTotalProgramatico) {
    ws.mergeCells(rCursor, 1, rCursor, 8);
    ws.getCell(rCursor, 1).value = 'Totales por Estructura Programática:';
    for (let c = 9; c <= 17; c++) {
      const colL = String.fromCharCode(64 + c);
      ws.getRow(rCursor).getCell(c).value = { formula: `SUM(${colL}${rDataStart}:${colL}${rDataEnd})` };
    }
    rCursor++;
  }

  ws.mergeCells(rCursor, 1, rCursor, 8);
  ws.getCell(rCursor, 1).value = 'Totales:';
  for (let c = 9; c <= 17; c++) {
    const colL = String.fromCharCode(64 + c);
    ws.getRow(rCursor).getCell(c).value = totalesAlterados && totalesAlterados[c] !== undefined
      ? totalesAlterados[c]
      : { formula: `SUM(${colL}${rDataStart}:${colL}${rDataEnd})` };
  }
  rCursor += 2;
  ws.mergeCells(rCursor, 1, rCursor, 17);
  ws.getCell(rCursor, 1).value = `Total Funcionarios: ${totalFuncionariosOverride ?? filas.length}`;

  return {
    originalname: 'planilla_sigep_qa.xlsx',
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  };
}

const padronBase = () => FUNCIONARIOS_SINTETICOS.map(f => ({
  id: f.id,
  verificada: true,
  tipoPersonal: f.tipoPersonal,
  cargo: f.cargo,
  identidad: f.identidad,
}));

test('parsea planilla SIGEP de 17 columnas sin caché de fórmulas, valida exactamente totales 28,108.00 / 3,572.55 / 24,535.45 y enmascara cuentas bancarias', async () => {
  const archivo = await construirLibroSigepSintetico();
  const { formato, filas, metadatos } = await leerArchivoDetallado(archivo, { periodo: '2026-09' });

  expect(formato).toBe('SIGEP');
  expect(filas).toHaveLength(3);
  expect(metadatos.tipoPlanilla).toBe('Extraordinaria');
  expect(metadatos.estadoOrigen).toBe('FIRMADO');
  expect(metadatos.firmaDigitalVerificada).toBe(false);
  expect(metadatos.avisoEstadoOrigen).toMatch(/FIRMADO/);
  expect(metadatos.estructuraProgramatica.programa).toBe('760');
  expect(metadatos.estructuraProgramatica.resumen).toContain('UE: 9 | Programa: 760');
  expect(metadatos.totalesCalculados).toEqual({
    haberBasico: 22912,
    bonoAntiguedad: 3432,
    otrosIngresos: 1764,
    totalIngresos: 28108,
    rcIva: 0,
    afp: 3572.55,
    otrosDescuentos: 0,
    totalDescuentos: 3572.55,
    liquidoPagable: 24535.45,
  });
  expect(metadatos.observacionesPlanilla).toEqual([]);

  // Verifica enmascaramiento bancario y ausencia de cuenta cruda en JSON
  expect(filas[0].datos.cuentaBancariaEnmascarada).toBe('**********1122');
  expect(enmascararCuentaBancaria('10000099001122')).toBe('**********1122');
  expect(JSON.stringify(filas)).not.toContain('10000099001122');

  const resultado = conciliar(filas, padronBase(), metadatos);
  expect(resultado.estado).toBe('VALIDADA');
  expect(resultado.pendientes).toEqual([]);
  expect(resultado.validadas).toHaveLength(3);

  // Verifica cálculo contributivo CSC 10% sobre Total Ganado sin deducir AFP/RC-IVA/Descuentos
  const trabajadores = trabajadoresDe(filas, padronBase());
  const liquidacion = calcularLiquidacionNominaDigital(trabajadores, true);
  expect(liquidacion.totales.totalAfp1271).toBe(3572.55);
  expect(liquidacion.totales.totalLiquidoPagable).toBe(24535.45);
  expect(liquidacion.totales.totalGanadoGlobal).toBe(28108);
  expect(liquidacion.totales.totalConsolidadoAporte).toBe(2810.8);
});

test('soporta cabeceras desplazadas, encabezados abreviados y orden de nombres NOMBRES APELLIDOS sin falsos positivos', async () => {
  const filasMixtas = FUNCIONARIOS_SINTETICOS.map((f, idx) => ({
    ...f,
    nombreOrdenado: idx === 0
      ? [f.identidad.nombres, f.identidad.primerApellido, f.identidad.segundoApellido].join(' ').toUpperCase()
      : undefined,
  }));
  const archivo = await construirLibroSigepSintetico({
    nombreHoja: 'Hoja1',
    filaInicio: 4,
    cabecerasAbreviadas: true,
    filas: filasMixtas,
  });
  const filas = await leerArchivo(archivo, false, { periodo: '2026-09' });
  const res = conciliar(filas, padronBase());
  expect(res.estado).toBe('VALIDADA');
});

test('bloquea inconsistencias aritméticas, período incompatible, totales alterados, fórmulas maliciosas y trabajadores fuera de Afiliaciones', async () => {
  // 1. Totales alterados + período erróneo + total funcionarios erróneo
  const archivoMalPeriodo = await construirLibroSigepSintetico({
    mesTexto: 'Agosto',
    totalesAlterados: { 12: 99999 },
    totalFuncionariosOverride: 99,
  });
  const resM = await leerArchivoDetallado(archivoMalPeriodo, { periodo: '2026-09' });
  const concM = conciliar(resM.filas, padronBase(), resM.metadatos);
  expect(concM.estado).toBe('OBSERVADA');
  expect(concM.pendientes.map(o => o.codigo)).toEqual(expect.arrayContaining([
    'PERIODO_INCOMPATIBLE',
    'TOTALES_PLANILLA_INCONSISTENTES',
    'FUNCIONARIOS_INCONSISTENTES',
  ]));

  // 2. Trabajador no afiliado + omitido en Extraordinaria + fórmula peligrosa
  const wb = new ExcelJS.Workbook();
  const bufGen = await generarExcelSigep({
    empresa: { razonSocial: 'ENTIDAD QA', numeroPatronal: '420-01-0001' },
    periodo: '2026-09',
    filas: [{
      nombreCompleto: 'EXTERNOSIN AFILIACION QA',
      documentoOriginal: '9998887',
      nac: 'BO',
      fechaNacimiento: '01/01/1990',
      itemBaja: '999',
      diasPagados: 30,
      cuentaBancariaEnmascarada: '',
      cargo: 'CARGO',
      haberBasico: 2500,
      bonoAntiguedad: 1000,
      otrosIngresos: 0,
      rcIva: 0,
      afp: 444.85,
      otrosDescuentos: 0,
    }],
  });
  await wb.xlsx.load(bufGen);
  wb.worksheets[0].getRow(10).getCell(12).value = { formula: 'HYPERLINK("http://evil.invalid","x")', result: 3500 };
  const bufPeligroso = Buffer.from(await wb.xlsx.writeBuffer());
  const resPeligro = await leerArchivoDetallado({ originalname: 'peligro.xlsx', buffer: bufPeligroso }, { periodo: '2026-09' });
  const concPeligro = conciliar(resPeligro.filas, padronBase(), resPeligro.metadatos);
  expect(concPeligro.pendientes.map(o => o.codigo)).toEqual(expect.arrayContaining([
    'CELDA_NO_PERMITIDA',
    'SIN_AFILIACION_VALIDA',
    'OMITIDA',
  ]));
});

test('calcula nivelación SMN Bs 3.300 sobre Haber Básico < 3.300 sin restar AFP de la cotización patronal CSC', () => {
  // Ejemplo oficial de AGENTS.md: HB=2.500 + Bonos=1.000 -> TG=3.500 -> Base10=350 + DifSmn10=80 -> Total=430.00 Bs
  const liq = calcularLiquidacionNominaDigital([{
    ci: '9100099',
    apellidosNombres: 'PRUEBA NIVELACION SMN',
    diasPagados: 30,
    haberBasico: 2500,
    bonoAntiguedad: 1000,
    otrosBonos: 0,
    afp: 444.85,
    rcIva: 0,
    otrosDescuentos: 0,
    origenSigep: true,
    tipoPersonal: 'PERMANENTE',
  }], true);
  expect(liq.totales.totalGanadoGlobal).toBe(3500);
  expect(liq.tabla2_diferenciaSmn.totalDiferenciaSmn).toBe(800);
  expect(liq.totales.subtotalPlanillaGeneral).toBe(350);
  expect(liq.totales.subtotalPlanillaDiferencia).toBe(80);
  expect(liq.totales.totalConsolidadoAporte).toBe(430);
  expect(liq.totales.totalAfp1271).toBe(444.85);
  expect(liq.totales.totalLiquidoPagable).toBe(3055.15);
});
