const { Prisma } = require('.prisma/integra-app-client');
const { PDFDocument } = require('pdf-lib');
const { contexto, periodosTexto, renderizar, tipos } = require('./recibos-institucionales');

const periodo = (mes, mora = {}, recargos = '0.00') => ({
  periodo: mes,
  datos: {
    razonSocial: 'Empresa Ficticia QA',
    dependientes: 2,
    aporte: '330.00',
    recargos,
    detalles: [{ porcentajeAporte: '10.00' }, { porcentajeAporte: '10.00' }],
    portal: {
      formulario: { regionalMora: 'REGIONAL LA PAZ', seccionC: { totalCotizaciones: { totalPlanilla: 3300 } } },
      liquidacion: { resultado: { diasRetrasoMora: 0, actualizacionMora: 0, interesMora: 0,
        multa10InteresMora: 0, multa1PorcientoPlazoMora: 0, ...mora } },
    },
  },
});
const pagador = { version: 1, documento: '999001', nombre: 'Representante Ficticio QA' };
const pago = { pagos: [{ banco: 'Banco QA' }] };
const fecha = new Date('2026-12-04T19:00:00Z');

test('representa períodos discontinuos y rangos entre gestiones', () => {
  expect(periodosTexto(['2026-05', '2025-12', '2026-01', '2026-08']))
    .toBe('DICIEMBRE DE 2025 A ENERO DE 2026, MAYO DE 2026 Y AGOSTO DE 2026');
});

test('concilia montos de períodos discontinuos, recargos y desglose de multas para ambos recibos', async () => {
  const mora = { diasRetrasoMora: 20, actualizacionMora: 2.35, interesMora: 1.15,
    multa10InteresMora: 0.12, multa1PorcientoPlazoMora: 3.33 };
  const filas = [periodo('2026-01', mora, '6.95'), periodo('2026-05')];
  const revision = { total: new Prisma.Decimal('666.95') };
  const datos = contexto(revision, filas, pago, [{ pagador }], fecha);
  expect(datos).toMatchObject({ total: '666.95', aporte: '660.00', salario: '6600.00', actualizacion: '2.35',
    intereses: '1.15', multaIntereses: '0.12', multaPlanillas: '3.33', multaBaja: '0.00',
    multaAfiliacion: '0.00', multaNovedades: '0.00', multas: '3.45', ministerioSalud: '0.00',
    mora: [['2026-01', 20], ['2026-05', 0]] });
  for (const tipo of Object.keys(tipos)) {
    const pdf = await PDFDocument.load(await renderizar(tipo, datos, true));
    expect(pdf.getPageCount()).toBe(1);
  }
  expect(() => contexto({ total: new Prisma.Decimal('666.94') }, filas, pago, [{ pagador }], fecha)).toThrow(/no concilian/);
  const sinSalario = periodo('2026-01');
  sinSalario.datos.portal.formulario.seccionC.totalCotizaciones.totalPlanilla = 0;
  expect(() => contexto({ total: new Prisma.Decimal('330.00') }, [sinSalario], pago, [{ pagador }], fecha)).toThrow(/no son válidos/);
});

test('informa tasas incompatibles y exige una designación común para consolidar', () => {
  const fila = periodo('2026-01');
  const revision = { total: new Prisma.Decimal('330.00') };
  expect(() => contexto(revision, [fila], pago, [{ pagador: null }], fecha)).toThrow(/pendiente de designación/);
  expect(() => contexto(revision, [fila], pago, [{ pagador }, { pagador: { ...pagador, documento: '999002' } }], fecha))
    .toThrow(/distintos representantes/);
  fila.datos.detalles[0].porcentajeAporte = '3.00';
  expect(() => contexto(revision, [fila], pago, [{ pagador }], fecha)).toThrow(/compatible con la plantilla/);
});
