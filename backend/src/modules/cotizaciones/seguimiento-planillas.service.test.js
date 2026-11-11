jest.mock('../../config/prisma-client', () => ({ empresa: { findMany: jest.fn() }, reciboAporte: { findMany: jest.fn().mockResolvedValue([]) } }));
const prisma = require('../../config/prisma-client');
const { construirRespuesta, consultar } = require('./seguimiento-planillas.service');
const empresa = (planillas = [], matrices = []) => ({ id: 10, razonSocial: 'Caminos del Sur', nit: '123456', planillasSalarios: planillas, matrizAportes: matrices });
const planilla = (extra = {}) => ({ id: 1, periodoGestion: 2026, periodoMes: 10, estado: 'PRESENTADA', creadoEn: new Date('2026-11-01T02:00:00Z'), ...extra });
const consultarFila = (p, fecha, matrices = []) => construirRespuesta([empresa([p], matrices)], {}, new Date(fecha)).registros[0];

describe('Seguimiento de planillas: fechas civiles y evidencia de cumplimiento', () => {
  test('permanece vigente hasta las 23:59:59 de La Paz y vence al comenzar el siguiente día', () => {
    const p = planilla();
    const vigente = consultarFila(p, '2026-12-01T03:59:59Z');
    expect(vigente).toMatchObject({ fechaLimite: '2026-11-30', categoria: 'PENDIENTE', indicador: 'Vence hoy', diasRestantes: 0, fechaRegistro: '2026-10-31' });
    expect(consultarFila(p, '2026-12-01T04:00:00Z')).toMatchObject({ categoria: 'FUERA_PLAZO', diasVencidos: 1, fechaLimite: '2026-11-30' });
    expect(p.estado).toBe('PRESENTADA');
  });
  test.each([[2024, 1, '2024-02-29'], [2025, 1, '2025-02-28'], [2026, 12, '2027-01-31']])('respeta calendario %i/%i', (periodoGestion, periodoMes, fechaLimite) => {
    expect(consultarFila(planilla({ periodoGestion, periodoMes }), '2024-01-01T12:00:00Z').fechaLimite).toBe(fechaLimite);
  });
  test('usa el plazo individual sin extender el máximo y conserva fechas civiles UTC', () => {
    expect(consultarFila(planilla({ sancion: { fechaLimitePresentacion: new Date('2026-11-15') } }), '2026-11-16T12:00:00Z')).toMatchObject({ fechaLimite: '2026-11-15', diasVencidos: 1 });
    expect(consultarFila(planilla({ sancion: { fechaLimitePresentacion: '2027-01-31' } }), '2026-11-16T12:00:00Z').fechaLimite).toBe('2026-11-30');
  });
  test('no inventa plazos ni marca como al día una aprobación sin evidencia de pago', () => {
    expect(consultarFila(planilla({ periodoMes: 0, estado: 'APROBADA' }), '2026-12-03T12:00:00Z')).toMatchObject({ periodo: null, fechaLimite: null, categoria: 'SIN_CLASIFICAR' });
  });
  test('reconoce pago vigente y conserva el historial de regularización tardía', () => {
    const matriz = { id: 1, planillaSalariosId: 1, estadoAporte: 'VIGENTE', fechaPago: '2026-12-02', fechaVencimiento: '2026-11-30' };
    expect(consultarFila(planilla(), '2026-12-03T12:00:00Z', [matriz])).toMatchObject({ categoria: 'AL_DIA', regularizadaFueraPlazo: true, fechaLimite: '2026-11-30' });
  });
  test('un depósito reportado requiere conciliación; no se descuenta de la deuda', () => {
    expect(consultarFila(planilla({ recibosAporte: [{ estado: 'PAGADO', montoDepositadoReportado: 100 }] }), '2026-11-10T12:00:00Z')).toMatchObject({ categoria: 'POR_PAGAR', importePendiente: null });
  });
  test('clasifica obligaciones financieras vencidas sin calcular recargos', () => {
    const p = planilla({ recibosAporte: [{ estado: 'PENDIENTE_PAGO', totalLiquidado: '330.50' }] });
    expect(consultarFila(p, '2026-11-10T12:00:00Z')).toMatchObject({ categoria: 'POR_PAGAR', importePendiente: 330.5 });
    expect(consultarFila(p, '2026-12-10T12:00:00Z')).toMatchObject({ categoria: 'FUERA_PLAZO', importePendiente: 330.5 });
  });
  test('incluye empresas sin planillas, períodos distintos y matrices sin duplicar', () => {
    const datos = [empresa([planilla(), planilla({ id: 2, periodoMes: 9 })], [{ id: 3, planillaSalariosId: 1, periodoGestion: 2026, periodoMes: 10, estadoAporte: 'PENDIENTE' }]), { ...empresa(), id: 11 }];
    const res = construirRespuesta(datos, {}, new Date('2026-11-10T12:00:00Z'));
    expect(res.total).toBe(3);
    expect(res.resumen).toMatchObject({ empresas: 2, PENDIENTE: 1, FUERA_PLAZO: 1, SIN_CLASIFICAR: 1 });
  });
  test('busca en todo el conjunto antes de paginar y cuenta según el texto de búsqueda', () => {
    const datos = Array.from({ length: 60 }, (_, i) => ({ ...empresa([planilla({ id: i })]), id: i, nit: `NIT-${i}`, razonSocial: `Empresa ${i}` }));
    const res = construirRespuesta(datos, { pagina: 2, categoria: 'PENDIENTE' }, new Date('2026-11-10T12:00:00Z'));
    expect(res.registros).toHaveLength(25);
    expect(res.total).toBe(60);
    expect(res.resumen.PENDIENTE).toBe(60);
    expect(construirRespuesta(datos, { q: 'eMPResa 59' }).registros[0].empresaId).toBe(59);
    expect(construirRespuesta(datos, { q: 'NIT-59' }).resumen.empresas).toBe(1);
    expect(construirRespuesta(datos, { q: '10/2026' }).total).toBe(60);
    expect(construirRespuesta(datos, { q: 'inexistente' }).total).toBe(0);
  });
  test('ordena pendientes por vencimiento y permite invertir el orden', () => {
    const datos = [empresa([planilla({ id: 1, periodoMes: 11 }), planilla({ id: 2, periodoMes: 10 })])];
    expect(construirRespuesta(datos, { categoria: 'PENDIENTE' }, new Date('2026-11-10')).registros.map(r => r.planillaId)).toEqual([2, 1]);
    expect(construirRespuesta(datos, { categoria: 'PENDIENTE', orden: 'desc' }, new Date('2026-11-10')).registros.map(r => r.planillaId)).toEqual([1, 2]);
  });
  test('consulta Prisma y propaga errores sin sustituirlos por datos simulados', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa()]);
    expect((await consultar({})).resumen.empresas).toBe(1);
    prisma.empresa.findMany.mockRejectedValueOnce(new Error('Base no disponible'));
    await expect(consultar({})).rejects.toThrow('Base no disponible');
  });
  test('advierte cuando falta el esquema de recibos sin inventar pagos ni ocultar otros errores', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa([planilla()])]);
    prisma.reciboAporte.findMany.mockRejectedValueOnce({ code: 'P2021', meta: { table: 'public.recibos_aporte' } });
    const respuesta = await consultar({});
    expect(respuesta.advertencia).toContain('no se pueden verificar');
    expect(respuesta.resumen.AL_DIA).toBe(0);
    prisma.reciboAporte.findMany.mockRejectedValueOnce(new Error('Conexión perdida'));
    await expect(consultar({})).rejects.toThrow('Conexión perdida');
  });
});
