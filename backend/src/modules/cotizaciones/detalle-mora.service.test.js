jest.mock('../modulos/modulos.service', () => ({ listarModulos: jest.fn(async ({ rolId }) => rolId === 1 ? [{ mdl_ruta: '/cotizaciones' }] : []) }));
jest.mock('../../config/prisma-client', () => ({
  empresa: { findMany: jest.fn(), findUnique: jest.fn() },
  corteMora: { findFirst: jest.fn(), create: jest.fn() },
  $queryRaw: jest.fn(), $transaction: jest.fn(),
}));
jest.mock('../../services/ufv.service', () => ({ consultarRango: jest.fn() }));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const prisma = require('../../config/prisma-client');
const Ufv = require('../../services/ufv.service');
const { calcularHojaMora, desplazarFecha } = require('../../services/liquidacion-portal');
const { construirEmpresa, formatearPeriodosEnMora } = require('./detalle-mora.service');
const { prepararPeriodos, fechaIngresoMora, calcularGastosJudiciales, evaluarActuacion, seguimientoConvenio } = require('./mora-periodos');
const { general, portalEmpleador } = require('./cotizaciones.routes');

const planilla = (mes, extra = {}) => ({ id: mes, periodoGestion: 2026, periodoMes: mes, estado: 'PRESENTADA', totalAporte: 10000, ...extra });
const empresa = (extra = {}) => ({
  id: 7, razonSocial: 'Caminos SRL', nit: '123', tipoEmpleador: 'PRIVADO', estado: 'activo',
  fechaAfiliacion: '2026-01-01', accesoPortal: { numeroPatronal: '730-01-0001' },
  matrizAportes: [], planillasSalarios: [], notasAviso: [], notasCargo: [], informesCoactivos: [], conveniosPago: [], ...extra,
});
function calcular(e, hoy) {
  const fuentes = prepararPeriodos(e, hoy);
  const ufv = new Map(fuentes.morosos.map(m => [m.vencimiento, 3]));
  ufv.set(desplazarFecha(hoy, -1), 3.03);
  return construirEmpresa(e, fuentes, ufv);
}

describe('períodos en mora', () => {
  test('reconoce empresas de alta en Afiliación y utiliza sus datos oficiales', () => {
    const e = empresa({ estado: 'alta', accesoPortal: null, numeroPatronal: '420-01-0001',
      correoOficial: 'empresa@example.invalid', celularOficial: '70000000' });
    expect(calcular(e, '2026-03-02')).toMatchObject({
      registraSaldoCero: true, numeroPatronal: '420-01-0001', correo: 'empresa@example.invalid', celular: '70000000',
      detallePeriodos: [{ periodo: '2026-01' }],
    });
  });

  test.each([[1, '2026-03-02'], [2, '2026-04-01'], [10, '2026-12-01'], [11, '2027-01-01'], [12, '2027-02-01']])(
    'mes %s entra en mora en %s (primer día hábil post-vencimiento)', (mes, ingreso) => expect(fechaIngresoMora(2026, mes)).toBe(ingreso),
  );
  test('respeta un vencimiento administrativo posterior y distingue los pendientes', () => {
    const e = empresa({ matrizAportes: [{ periodoGestion: 2026, periodoMes: 1, fechaVencimiento: '2026-03-10', estadoAporte: 'PENDIENTE' }] });
    const febrero = calcular(e, '2026-03-10');
    expect(febrero.detallePeriodos).toHaveLength(0);
    expect(febrero.pendientes[0]).toMatchObject({ periodo: '2026-01', ingresoMora: '2026-03-11' });
    expect(calcular(e, '2026-03-11').detallePeriodos.map(p => p.periodo)).toEqual(['2026-01']);
  });
  test('identifica el período devengado durante toda la progresión anual y conserva los saltos', () => {
    for (let mes = 1; mes <= 12; mes += 1) {
      const hoy = `2026-${String(mes).padStart(2, '0')}-05`;
      const resultado = calcular(empresa(), hoy);
      expect(resultado.detallePeriodos.map(p => p.mes)).toEqual(Array.from({ length: Math.max(mes - 2, 0) }, (_, i) => i + 1));
    }
    const conSaltos = calcular(empresa({ planillasSalarios: [planilla(2, { estado: 'APROBADA' })] }), '2026-05-01');
    expect(conSaltos.detallePeriodos.map(p => p.periodo)).toEqual(['2026-01', '2026-03']);
  });
  test('la proyección calcula plazos y distingue una actuación habilitada de un documento emitido', () => {
    const deuda = { etapa: 'NOTA_DE_AVISO', cargoHabilitadoDesde: '2026-03-15', total: 500 };
    expect(evaluarActuacion(deuda, '2026-03-14')).toEqual({ tipo: 'cargo', estado: 'EN_PLAZO', fecha: '2026-03-15', dias: 1 });
    expect(evaluarActuacion(deuda, '2026-03-15')).toMatchObject({ estado: 'HABILITADA', dias: 0 });
    expect(evaluarActuacion({ ...deuda, total: null }, '2026-03-16')).toMatchObject({ estado: 'SIN_LIQUIDACION', dias: -1 });
    expect(evaluarActuacion({ ...deuda, congelado: true }, '2026-03-16')).toMatchObject({ estado: 'CONGELADO', tipo: null });
    expect(seguimientoConvenio({ estado: 'VIGENTE', cuotas: [{ estado: 'PENDIENTE', fechaVencimiento: '2026-03-15' }] }, '2026-03-16'))
      .toEqual({ estadoSeguimiento: 'INCUMPLIDO', cuotasVencidas: 1 });
  });
  test('varios meses independientes y uso exclusivo de planillas válidas', () => {
    const e = empresa({ planillasSalarios: [planilla(1, { estado: 'APROBADA' }), planilla(3, { estado: 'RECHAZADA', totalAporte: 500 }),
      planilla(4, { estado: 'BORRADOR', totalAporte: 600 }), planilla(5, { totalAporte: 2500 })] });
    expect(calcular(e, '2026-07-01').detallePeriodos.map(p => [p.periodo, p.tipoCalculo, p.capital, p.planillaId])).toEqual([
      ['2026-02', 'REFERENCIAL', 10000, 1], ['2026-03', 'REFERENCIAL', 10000, 1], ['2026-04', 'REFERENCIAL', 10000, 1], ['2026-05', 'REAL', 2500, 5],
    ]);
  });
  test('sin referencia ni UFV se conserva un importe indeterminado', () => {
    const e = empresa({ planillasSalarios: [planilla(2)] });
    expect(calcular(e, '2026-04-01').detallePeriodos[0]).toMatchObject({ total: null, tipoCalculo: 'INSUFICIENTE', capital: null });
    expect(construirEmpresa(e, prepararPeriodos(e, '2026-04-01'), new Map())).toMatchObject({ deudaCompleta: false, ufvDisponible: false });
  });
  test('regularizaciones y pagos parciales verificados se distinguen', () => {
    const e = empresa({ planillasSalarios: [planilla(1, { estado: 'APROBADA' }), planilla(2, { estado: 'APROBADA' })],
      declaracionesGestion: [
        { periodo: '2026-01', estado: 'APROBADA', total: 11000, decision: { recibo: { total: 11000 } } },
        { periodo: '2026-02', estado: 'APROBADA', total: 11000, decision: { recibo: { total: 5000, numero: 'REC-01' } } },
      ] });
    expect(calcular(e, '2026-04-10').detallePeriodos).toMatchObject([{ periodo: '2026-02', tipoCalculo: 'REAL', pagos: 5000, recibo: 'REC-01' }]);
  });
  test('devengados exactos y gastos judiciales por período, sin capitalización', () => {
    const e = empresa({ planillasSalarios: [planilla(1), planilla(2), planilla(3), planilla(4)],
      notasAviso: [
        { id: 1, fechaEmision: '2026-03-01', fechaVencimiento: '2026-03-11', periodosDeudores: '["2026-01"]', estado: 'EMITIDA' },
        { id: 2, fechaEmision: '2026-04-01', fechaVencimiento: '2026-04-11', periodosDeudores: '["2026-02"]', estado: 'EMITIDA' },
        { id: 3, fechaEmision: '2026-05-10', fechaVencimiento: '2026-05-20', periodosDeudores: '["2026-03"]', estado: 'EMITIDA' },
      ],
      notasCargo: [
        { id: 10, notaAvisoId: 1, fechaEmision: '2026-03-11', estado: 'ESCALADA' },
        { id: 11, notaAvisoId: 2, fechaEmision: '2026-04-11', estado: 'EMITIDA' },
      ],
      informesCoactivos: [{ id: 100, notaCargoId: 10, fechaEmision: '2026-03-25', estadoProceso: 'EN_PROCESO' }] });
    const antes = calcular(e, '2026-03-10').detallePeriodos[0];
    expect(antes).toMatchObject({ etapa: 'NOTA_DE_AVISO', gastosJudiciales: 0, cargoHabilitadoDesde: '2026-03-11' });
    for (const hoy of ['2026-06-01', '2026-06-02']) {
      const [enero, febrero, marzo, abril] = calcular(e, hoy).detallePeriodos;
      const esperado = calcularHojaMora({ fechaPago: hoy, fechaObligacionFormal: febrero.vencimiento, aporteBase: 10000,
        cotizacionUltimaPlanilla: 10000, tasaInteresAnualMora: febrero.tasa }, 3, 3.03);
      expect(febrero.totalDevengados).toBe(esperado.totalLiquidacionMora);
      expect(enero).toMatchObject({ etapa: 'PROCESO_COACTIVO', gastosJudiciales: calcularGastosJudiciales(enero.totalDevengados) });
      expect(febrero).toMatchObject({ etapa: 'NOTA_DE_CARGO', gastosJudiciales: calcularGastosJudiciales(febrero.totalDevengados) });
      expect(marzo).toMatchObject({ etapa: 'NOTA_DE_AVISO', gastosJudiciales: 0 });
      expect(abril).toMatchObject({ etapa: 'MORA_INICIAL', gastosJudiciales: 0 });
    }
    expect(calcularGastosJudiciales(10850)).toBe(325.50);
  });
  test('formatea rangos sin duplicados', () => {
    const p = (gestion, mes) => ({ gestion, mes });
    expect(formatearPeriodosEnMora([p(2026, 1), p(2025, 12), p(2026, 1), p(2026, 3)])).toBe('diciembre 2025 - enero 2026, marzo 2026 (3 meses)');
  });
});

describe('API interna de cobranza', () => {
  const app = express();
  app.use('/api/cotizaciones', general);
  app.use('/api/portal-empleador', portalEmpleador);
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
  const auth = (r, rol = 'admin') => r.set('Authorization', `Bearer ${jwt.sign({ sub: 1, rolId: 1, rolCodigo: rol }, env.jwtSecret)}`);
  const base = '/api/cotizaciones/reportes/detalle-mora';
  beforeEach(() => {
    prisma.$transaction.mockImplementation(cb => cb(prisma));
    prisma.corteMora.findFirst.mockResolvedValue(null);
    prisma.corteMora.create.mockResolvedValue({ registrado: new Date() });
    Ufv.consultarRango.mockResolvedValue({ registros: [] });
  });
  test('protege informes e histórico frente al portal y roles ajenos', async () => {
    expect((await request(app).get(base)).status).toBe(401);
    for (const ruta of [base, `${base}/archivo`, `${base}/7/historico`, '/api/cotizaciones/informes-coactivos']) {
      expect((await auth(request(app).get(ruta), 'PORTAL_EMPLEADOR')).status).toBe(403);
      expect((await auth(request(app).get(ruta), 'medico')).status).toBe(403);
    }
    expect((await auth(request(app).post(`${base}/7/congelamientos`), 'cotizaciones')).status).toBe(403);
  });
  test('pagina sin guardar cortes al consultar el listado o la ficha', async () => {
    const empresas = Array.from({ length: 26 }, (_, i) => empresa({ id: i + 1, fechaAfiliacion: '2024-01-01', planillasSalarios: [planilla(1)] }));
    prisma.empresa.findMany.mockResolvedValue(empresas);
    prisma.empresa.findUnique.mockResolvedValue(empresas[25]);
    prisma.corteMora.create.mockClear();
    prisma.$transaction.mockClear();
    const res = await auth(request(app).get(base + '?pagina=2&registradas=1'));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ pagina: 2, paginas: 2, total: 26, totalDistribucion: 26 });
    expect(res.body.data.empresas.map(e => e.empresaId)).toEqual([26]);
    expect(res.body.data.empresas[0].detallePeriodos.length).toBeGreaterThan(0);
    await require('./detalle-mora.service').consultarEmpresa(26);
    expect(prisma.corteMora.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  test('los indicadores se sincronizan con la búsqueda y la categoría filtra la tabla', async () => {
    const empresas = [empresa(), empresa({ id: 8, razonSocial: 'Estatal SA', tipoEmpleador: 'PUBLICO',
      conveniosPago: [{ estado: 'VIGENTE', saldoInsoluto: 1000, fechaSuscripcion: '2026-03-01' }] }),
      empresa({ id: 9, razonSocial: 'Sin períodos vencidos', fechaAfiliacion: new Date() })];
    prisma.empresa.findMany.mockResolvedValue(empresas);
    prisma.empresa.findUnique.mockImplementation(async ({ where }) => empresas.find(e => e.id === where.id));
    const res = await auth(request(app).get(base + '?accion=PLAN_DE_PAGOS'));
    expect(res.status).toBe(200);
    expect(res.body.data.resumen).toMatchObject({ totalEmpresasEnMora: 2, empresasEnPlanPagos: 1 });
    expect(res.body.data.empresas.map(e => e.empresaId)).toEqual([8]);
    expect(Object.keys(res.body.data.resumen)).toHaveLength(6);
    expect(res.body.data.distribucion).toMatchObject({ MORA_INICIAL: 1, PLAN_DE_PAGOS: 1 });
    expect(res.body.data.totalDistribucion).toBe(2);
    const q = await auth(request(app).get(base + '?q=Caminos&tipo=Privada'));
    expect(q.body.data.resumen.totalEmpresasEnMora).toBe(1);
    expect(q.body.data.empresas.map(e => e.empresaId)).toEqual([7]);
    const padron = await auth(request(app).get(base + '?accion=PADRON'));
    expect(padron.body.data.empresas).toEqual([]);
  });

  test('aviso, cobro y plan pueden coexistir y solo el cobro cuenta como estado principal', () => {
    const e = empresa({
      planillasSalarios: [planilla(1), planilla(2), planilla(3)],
      notasAviso: [
        { id: 1, fechaEmision: '2026-03-01', periodosDeudores: '["2026-01"]', estado: 'EMITIDA' },
        { id: 2, fechaEmision: '2026-04-01', periodosDeudores: '["2026-02"]', estado: 'EMITIDA' },
      ],
      notasCargo: [{ id: 11, notaAvisoId: 1, fechaEmision: '2026-03-12', estado: 'EMITIDA' }],
      conveniosPago: [{ estado: 'VIGENTE', saldoInsoluto: 1000, fechaSuscripcion: '2026-05-02' }],
      matrizAportes: [{ periodoGestion: 2026, periodoMes: 3, estadoAporte: 'EN_CONVENIO' }],
    });
    const fila = calcular(e, '2026-06-01');
    const { filtrar, resumir } = require('./detalle-mora.service');
    expect(fila.estadoPrincipal).toBe('NOTA_DE_CARGO');
    expect(fila.informesCongelables).toEqual([]);
    expect(resumir([fila])).toMatchObject({ empresasConNotaCargo: 1, empresasConNotaAviso: 1, empresasEnPlanPagos: 1 });
    expect(filtrar([fila], { accion: 'NOTA_DE_AVISO' })).toEqual([fila]);
    expect(filtrar([fila], { principal: 'NOTA_DE_AVISO' })).toEqual([]);
  });
});

test('programa la evaluación y liquidación diaria en Bolivia con escalamiento automático', async () => {
  const servicio = require('./detalle-mora.service');
  const avanzar = jest.spyOn(servicio, 'avanzarEtapasAutomaticas').mockResolvedValue({ empresas: 0, avisos: 0, cargos: 0, informes: 0 });
  const consultar = jest.spyOn(servicio, 'actualizarTodas').mockResolvedValue([]);
  const agenda = jest.spyOn(require('node-cron'), 'schedule').mockImplementation((_, ejecutar) => ({ ejecutar }));
  const prevAuto = process.env.MORA_ESCALAMIENTO_AUTO;
  try {
    process.env.MORA_ESCALAMIENTO_AUTO = '1';
    const tarea = require('./mora.scheduler').iniciarCortesMora();
    expect(agenda).toHaveBeenCalledWith('5 0 * * *', expect.any(Function), { timezone: 'America/La_Paz', noOverlap: true });
    await Promise.resolve();
    expect(avanzar).toHaveBeenCalledTimes(1);
    expect(consultar).toHaveBeenCalledTimes(1);
    await tarea.ejecutar();
    expect(avanzar).toHaveBeenCalledTimes(2);
    expect(consultar).toHaveBeenCalledTimes(2);

    process.env.MORA_ESCALAMIENTO_AUTO = '0';
    const tareaPausada = require('./mora.scheduler').iniciarCortesMora();
    await Promise.resolve();
    await tareaPausada.ejecutar();
    expect(avanzar).toHaveBeenCalledTimes(2);
    expect(consultar).toHaveBeenCalledTimes(2);
  } finally {
    if (prevAuto === undefined) delete process.env.MORA_ESCALAMIENTO_AUTO;
    else process.env.MORA_ESCALAMIENTO_AUTO = prevAuto;
    avanzar.mockRestore();
    consultar.mockRestore();
    agenda.mockRestore();
  }
});

test('feriados regionales: 16 de julio afecta a La Paz (01) pero no a Santa Cruz (03) y 3 días hábiles para coactivo', () => {
  const { feriadosParaEmpresa, sumarDiasHabiles } = require('./feriados-mora');
  const { plazoNotaCargo } = require('./mora-periodos');
  const mapaFeriados = {
    nacionales: new Set(['2026-08-06']),
    porRegional: new Map([['LA_PAZ', new Set(['2026-07-16'])]]),
  };
  const ferLp = feriadosParaEmpresa(mapaFeriados, { regionalPatronal: '01' });
  const ferSc = feriadosParaEmpresa(mapaFeriados, { regionalPatronal: '03' });
  // Miércoles 15 jul + 3 días hábiles: en La Paz salta el jue 16 jul -> mar 21 jul; en Santa Cruz -> lun 20 jul
  expect(plazoNotaCargo('2026-07-15', ferLp)).toBe('2026-07-21');
  expect(plazoNotaCargo('2026-07-15', ferSc)).toBe('2026-07-20');
  // 10 días hábiles desde 2026-12-01 (martes) = 2026-12-15 (día 11)
  expect(sumarDiasHabiles('2026-12-01', 10, ferLp)).toBe('2026-12-15');
  // + 3 días hábiles = 2026-12-18 (día 14)
  expect(plazoNotaCargo('2026-12-15', ferLp)).toBe('2026-12-18');
});

test('continúa calculando meses posteriores por tasación de oficio mientras la empresa está en PROCESO_COACTIVO sin congelar', () => {
  const e = empresa({
    fechaAfiliacion: '2026-01-01',
    planillasSalarios: [{ id: 10, periodoGestion: 2025, periodoMes: 12, estado: 'APROBADA', totalAporte: 1617.74 }],
    matrizAportes: [{ periodoGestion: 2025, periodoMes: 12, estadoAporte: 'VIGENTE', fechaPago: '2026-01-15' }],
    notasAviso: [{ id: 1, fechaEmision: '2026-03-02', periodosDeudores: '["2026-01"]', estado: 'EMITIDA' }],
    notasCargo: [{ id: 2, notaAvisoId: 1, periodoMora: '2026-01', fechaEmision: '2026-03-16', estado: 'EMITIDA' }],
    informesCoactivos: [{ id: 3, notaCargoId: 2, fechaEmision: '2026-03-19', estadoProceso: 'EN_PROCESO', detallePeriodos: '["2026-01"]' }],
  });
  const res = calcular(e, '2026-06-05');
  expect(res.estadoPrincipal).toBe('PROCESO_COACTIVO');
  expect(res.detallePeriodos.map(p => [p.periodo, p.etapa, p.tipoCalculo, p.capital])).toEqual([
    ['2026-01', 'PROCESO_COACTIVO', 'REFERENCIAL', 1617.74],
    ['2026-02', 'MORA_INICIAL', 'REFERENCIAL', 1617.74],
    ['2026-03', 'MORA_INICIAL', 'REFERENCIAL', 1617.74],
    ['2026-04', 'MORA_INICIAL', 'REFERENCIAL', 1617.74],
  ]);
  expect(res.detallePeriodos.every(p => p.total > 0)).toBe(true);
});

test('genera correlativo anual CSC/DGE/DNAF/DS/COT/ITC/00X/202X para informes coactivos', async () => {
  const { generarNumeroInformeCoactivo } = require('./correlativo-informe-coactivo');
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    informeCoactivo: {
      findMany: jest.fn()
        .mockResolvedValueOnce([
          { numeroInforme: 'CSC/DGE/DNAF/DS/COT/ITC/001/2026' },
          { numeroInforme: 'CSC/DGE/DNAF/DS/COT/ITC/020/2026' },
        ])
        .mockResolvedValueOnce([]),
    },
  };
  expect(await generarNumeroInformeCoactivo(tx, '2026-12-04')).toBe('CSC/DGE/DNAF/DS/COT/ITC/021/2026');
  expect(await generarNumeroInformeCoactivo(tx, '2027-01-10')).toBe('CSC/DGE/DNAF/DS/COT/ITC/001/2027');
});
