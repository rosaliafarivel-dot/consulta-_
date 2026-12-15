const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { PDFDocument } = require('pdf-lib');
const { Prisma } = require('.prisma/integra-app-client');
const { capturar, enLetras } = require('./af06-datos');
jest.mock('../trazabilidad-documental/documentos.service', () => ({
  emitir: jest.fn(async entrada => ({ contenido: await entrada.renderizar() })),
}));
const { emitir, verificarSello } = require('./recibos');
const af06 = require('./af06');

const declaracion = () => ({ id: 'd1', empresaId: 1, codigo: 'CUT-2026-001', periodo: '2026-10', total: '690.00',
  pagoVerificado: { monto: '690.00', banco: 'Banco Unión S.A.', comprobante: 'DEP-123', fechaPago: '2026-11-16', fechaPresencial: '2026-11-17' },
  datos: { razonSocial: 'EMPRESA DE PRUEBA', nit: '123456', codigoPatronal: '730-99-9001', dependientes: 2,
    aporte: '660.00', complementarios: '0.00', recargos: '30.00', detalles: [{ totalGanado: '2500' }, { totalGanado: '3300' }],
    portal: { totales: { totalGanadoGlobal: 5800, subtotalPlanillaGeneral: 580, subtotalPlanillaDiferencia: 80 },
      liquidacion: { cot01: { regionalMora: 'LA PAZ' }, resultado: { diasRetrasoMora: 3, actualizacionMora: 10, interesMora: 10, multa10InteresMora: 1, multa1PorcientoPlazoMora: 9 } } } } });

describe('Recibo AF-06 desde la plantilla institucional', () => {
  test('captura salario real, nivelación y recargos sin recalcular la obligación', () => {
    expect(capturar(declaracion())).toMatchObject({ salario: '5800.00', aporte: '660.00', general: '580.00', nivelacion: '80.00', trabajadores: 2, diasMora: 3, regional: 'LA PAZ', actualizacion: '10.00', intereses: '10.00', multaIntereses: '1.00', multaPlanillas: '9.00', conceptoAportes: 'Enfermedad, maternidad, riesgo profesional' });
  });
  test('empresas privadas completan concepto de aportes y entidades publicas lo dejan en blanco', () => {
    const privada = declaracion();
    privada.empresa = { tipoEmpleador: 'PRIVADO' };
    expect(capturar(privada).conceptoAportes).toBe('Enfermedad, maternidad, riesgo profesional');

    const publica = declaracion();
    publica.empresa = { tipoEmpleador: 'PUBLICO' };
    expect(capturar(publica).conceptoAportes).toBeNull();
  });
  test('los datos ausentes o un desglose inconciliable no se inventan', () => {
    const d = declaracion(); delete d.datos.portal; d.datos.detalles = [];
    expect(capturar(d)).toMatchObject({ salario: null, general: null, nivelacion: null, intereses: null, recargos: '30.00', desgloseMora: false });
    const otro = declaracion(); otro.datos.portal.totales.subtotalPlanillaDiferencia = 99;
    otro.datos.portal.liquidacion.resultado.interesMora = 80;
    expect(capturar(otro)).toMatchObject({ general: null, nivelacion: null, intereses: null, desgloseMora: false });
  });
  test.each([['0', 'CERO 00/100 BOLIVIANOS'], ['21.01', 'VEINTIÚN 01/100 BOLIVIANOS'], ['330', 'TRESCIENTOS TREINTA 00/100 BOLIVIANOS'], ['1000000.99', 'UN MILLÓN 99/100 BOLIVIANOS']])('importe literal %s', (v, literal) => expect(enLetras(v)).toBe(literal));
  test.each(['690.00'])('emisión transaccional, PDF personalizado y Excel conciliado: pago %s', async monto => {
    const d = declaracion(); d.pagoVerificado.monto = monto;
    const tx = { reciboGestion: { create: jest.fn(async ({ data }) => data) } };
    const recibo = await emitir(tx, d, { id: 'decision-123456789012345678901234567890', fecha: new Date('2026-11-17T14:00:00Z') }, 'REVISOR DE PRUEBA');
    expect(recibo.total.toFixed(2)).toBe(monto);
    expect(recibo.datos.saldo).toBe(new Prisma.Decimal(690).minus(monto).toFixed(2));
    expect(recibo.complementaria).toBeNull();
    verificarSello(recibo);
    const pdf = await PDFDocument.load(recibo.contenido);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(165 / 25.4 * 72, 3);
    expect(pdf.getPage(0).getHeight()).toBeCloseTo(215 / 25.4 * 72, 3);
    const xlsx = await af06.excel(recibo.datos, recibo.sello);
    const w = new ExcelJS.Workbook(); await w.xlsx.load(xlsx); const s = w.worksheets[0];
    expect(s.getCell('L13').value).toBe(5800);
    expect(s.getCell('AA14').value).toBe(660);
    expect(s.getCell('B25').text).toContain('80,00');
    expect(s.getCell('B27').text).toContain('PAGO RECIBIDO');
    expect(s.getCell('F29').text).toBe(enLetras(monto));
    expect(s.getCell('K33').text).toContain('Banco Unión S.A.');
    expect(s.getCell('K35').text).toContain('Fecha depósito: 2026-11-16 | Presentación presencial: 2026-11-17');
    expect(s.getCell('A1').value).toBeNull(); expect(s.getImages()).toHaveLength(1);
    const zip = await JSZip.loadAsync(xlsx);
    expect(await zip.file('xl/worksheets/sheet1.xml').async('string')).toContain('paperWidth="165mm" paperHeight="215mm"');
    expect(s.pageSetup.printArea).toBe('A1:AB44');
    d.datos.portal.totales.totalGanadoGlobal = 1;
    expect(recibo.datos.af06.salario).toBe('5800.00');
    recibo.datos.af06.salario = '1.00'; expect(() => verificarSello(recibo)).toThrow();
  });
  test('una fuente histórica incompleta sigue emitiendo sin convertir ausencias en ceros', async () => {
    const d = declaracion(); delete d.datos.portal; d.datos.detalles = [];
    const tx = { reciboGestion: { create: async ({ data }) => data } };
    const r = await emitir(tx, d, { id: 'historico', fecha: new Date('2026-11-17T14:00:00Z') }, 'REVISOR');
    expect(r.datos.af06.salario).toBeNull(); expect((await PDFDocument.load(r.contenido)).getPageCount()).toBe(1);
  });
});
