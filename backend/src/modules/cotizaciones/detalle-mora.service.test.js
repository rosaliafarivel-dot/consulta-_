jest.mock('../../config/prisma-client', () => ({ empresa: { findMany: jest.fn() } }));
jest.mock('../../services/ufv.service', () => ({ consultarRango: jest.fn() }));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const prisma = require('../../config/prisma-client');
const Ufv = require('../../services/ufv.service');
const s = require('./detalle-mora.service');
const { general } = require('./cotizaciones.routes');

const fila = (extra = {}) => ({
  id: 1, periodoGestion: 2026, periodoMes: 10, estadoAporte: 'EN_MORA', fechaVencimiento: new Date('2026-11-30'),
  fechaPago: null, planillaSalarios: { totalAporte: 1000, sancion: null }, ...extra,
});
const empresa = (extra = {}) => ({
  id: 7, razonSocial: 'Caminos SRL', nit: '123', tipoEmpleador: 'PRIVADO', accesoPortal: { numeroPatronal: '730-01-0001' },
  matrizAportes: [fila()], notasAviso: [], notasCargo: [], informesCoactivos: [], conveniosPago: [], ...extra,
});

describe('días hábiles y escalación (vence 2026-11-30, lunes)', () => {
  const venc = '2026-11-30';
  test('el 1 de diciembre es día hábil 1 y Nota de Aviso', () => {
    expect(s.diasHabilesMora(venc, '2026-12-01')).toBe(1);
    expect(s.determinarAccion({ vencimientoMasAntiguo: venc, hoy: '2026-12-01' })).toMatchObject({ codigo: 'NOTA_DE_AVISO', diasHabilesMora: 1, documentoEmitido: false });
  });
  test('sábados y domingos no cuentan', () => {
    expect(s.diasHabilesMora('2026-12-04', '2026-12-07')).toBe(1);
    expect(s.diasHabilesMora('2026-12-04', '2026-12-06')).toBe(0);
  });
  test('día hábil 10 sigue en aviso, 11 pasa a cargo, 20 cargo, 21 coactivo', () => {
    const cod = (hoy) => s.determinarAccion({ vencimientoMasAntiguo: venc, hoy }).codigo;
    expect(s.diasHabilesMora(venc, '2026-12-14')).toBe(10);
    expect(cod('2026-12-14')).toBe('NOTA_DE_AVISO');
    expect(s.diasHabilesMora(venc, '2026-12-15')).toBe(11);
    expect(cod('2026-12-15')).toBe('NOTA_DE_CARGO');
    expect(cod('2026-12-28')).toBe('NOTA_DE_CARGO');
    expect(s.diasHabilesMora(venc, '2026-12-29')).toBe(21);
    expect(cod('2026-12-29')).toBe('PROCESO_COACTIVO');
  });
  test('un documento emitido de etapa superior prevalece; el plazo vencido prevalece sobre uno inferior', () => {
    const cargo = { estado: 'EMITIDA', fechaEmision: new Date('2026-12-02') };
    expect(s.determinarAccion({ vencimientoMasAntiguo: venc, hoy: '2026-12-03', notasCargo: [cargo] })).toMatchObject({ codigo: 'NOTA_DE_CARGO', documentoEmitido: true, fechaUltimaAccion: '2026-12-02' });
    const aviso = { estado: 'EMITIDA', fechaEmision: new Date('2026-12-01') };
    expect(s.determinarAccion({ vencimientoMasAntiguo: venc, hoy: '2026-12-15', notasAviso: [aviso] })).toMatchObject({ codigo: 'NOTA_DE_CARGO', documentoEmitido: false });
    expect(s.determinarAccion({ vencimientoMasAntiguo: venc, hoy: '2026-12-02', notasCargo: [{ ...cargo, estado: 'ANULADA' }] }).codigo).toBe('NOTA_DE_AVISO');
  });
  test('Plan de Pagos tiene prioridad con convenio vigente', () => {
    expect(s.determinarAccion({ vencimientoMasAntiguo: venc, hoy: '2027-03-01', convenioVigente: { fechaSuscripcion: new Date('2026-12-10') }, informes: [{ estadoProceso: 'EN_PROCESO' }] }))
      .toMatchObject({ codigo: 'PLAN_DE_PAGOS', fechaUltimaAccion: '2026-12-10' });
  });
});

describe('formato de períodos en mora', () => {
  const p = (gestion, mes) => ({ gestion, mes });
  test('rango continuo, un mes y discontinuos', () => {
    const enero_octubre = Array.from({ length: 10 }, (_, i) => p(2026, i + 1));
    expect(s.formatearPeriodosEnMora(enero_octubre)).toBe('enero 2026 - octubre 2026 (10 meses)');
    expect(s.formatearPeriodosEnMora([p(2026, 10)])).toBe('octubre 2026 (1 mes)');
    expect(s.formatearPeriodosEnMora([p(2026, 3), p(2026, 1), p(2026, 2), p(2026, 7)])).toBe('enero 2026 - marzo 2026, julio 2026 (4 meses)');
    expect(s.formatearPeriodosEnMora([p(2025, 12), p(2026, 1)])).toBe('diciembre 2025 - enero 2026 (2 meses)');
  });
});

describe('deuda coherente con liquidarMora', () => {
  test('UFV + interés BCB + 10 % sobre intereses + multa por presentación tardía', () => {
    const d = s.calcularDeudaPeriodo({ capital: 1000, fechaVencimiento: '2026-11-30', hoy: '2026-12-30', ufvVencimiento: 2, ufvHoy: 2.2, multaPlanilla: 10 });
    const actualizado = 1100;
    const intereses = Math.round(actualizado * (0.045 / 365) * 30 * 100) / 100;
    const multaInt = Math.round(intereses * 0.1 * 100) / 100;
    expect(d).toMatchObject({ capital: 1000, actualizacionUfv: 100, intereses, diasMora: 30, multaSobreIntereses: multaInt, multaFueraPlazo: 10 });
    expect(d.total).toBeCloseTo(actualizado + intereses + multaInt + 10, 2);
  });
  test('sin UFV oficial usa factor 1 y la empresa lo informa', () => {
    const f = s.construirEmpresa(empresa(), '2026-12-30', new Map());
    expect(f.ufvDisponible).toBe(false);
    expect(f.desgloseDeuda.actualizacionUfv).toBe(0);
    expect(f.montoDeuda).toBeCloseTo(f.desgloseDeuda.capital + f.desgloseDeuda.intereses + f.desgloseDeuda.multas, 2);
  });
  test('período sin declarar tiene capital 0 y empresas al día se excluyen', () => {
    const f = s.construirEmpresa(empresa({ matrizAportes: [fila({ planillaSalarios: null })] }), '2026-12-30', new Map());
    expect(f).toMatchObject({ periodosSinDeclarar: 1, montoDeuda: 0 });
    expect(s.construirEmpresa(empresa({ matrizAportes: [fila({ estadoAporte: 'VIGENTE', fechaPago: new Date('2026-11-20') })] }), '2026-12-30', new Map())).toBeNull();
  });
  test('último período cancelado y tipo normalizado', () => {
    const e = empresa({ tipoEmpleador: 'PUBLICO', matrizAportes: [fila(), fila({ id: 2, periodoMes: 9, estadoAporte: 'VIGENTE', fechaPago: new Date('2026-10-20') })] });
    expect(s.construirEmpresa(e, '2026-12-02', new Map())).toMatchObject({ ultimoPeriodoCancelado: 'septiembre 2026', tipo: 'Pública', numeroPatronal: '730-01-0001' });
  });
});

describe('GET /api/cotizaciones/reportes/detalle-mora', () => {
  const app = express();
  app.use('/api/cotizaciones', general);
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
  const token = jwt.sign({ sub: 1, rolCodigo: 'ADMIN' }, env.jwtSecret);
  beforeEach(() => { prisma.empresa.findMany.mockReset(); Ufv.consultarRango.mockReset().mockResolvedValue({ registros: [] }); });

  test('requiere autenticación', async () => {
    expect((await request(app).get('/api/cotizaciones/reportes/detalle-mora')).status).toBe(401);
  });
  test('devuelve KPIs globales y aplica filtros a la tabla', async () => {
    prisma.empresa.findMany.mockResolvedValue([
      empresa(),
      empresa({ id: 8, razonSocial: 'Estatal SA', tipoEmpleador: 'PUBLICO', accesoPortal: { numeroPatronal: '730-01-0002' }, conveniosPago: [{ estado: 'VIGENTE', fechaSuscripcion: new Date('2026-12-01') }] }),
    ]);
    const res = await request(app).get('/api/cotizaciones/reportes/detalle-mora?accion=PLAN_DE_PAGOS').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.resumen).toMatchObject({ totalEmpresasEnMora: 2, empresasEnPlanPagos: 1 });
    expect(res.body.data.empresas).toHaveLength(1);
    expect(res.body.data.empresas[0].nombreEmpresa).toBe('Estatal SA');
    const q = await request(app).get('/api/cotizaciones/reportes/detalle-mora?q=730-01-0001&tipo=Privada').set('Authorization', `Bearer ${token}`);
    expect(q.body.data.empresas.map((e) => e.empresaId)).toEqual([7]);
  });
});
