const { vencimiento, situacion, dinero, impedimentos, requisitos, diaBolivia, mensajeDocumentosPendientes } = require('./reglas');
const { desdePlanilla } = require('./recepcion');
describe('Gestión de Planillas: reglas institucionales', () => {
  test.each([[2026, 9, '2026-10-31'], [2026, 1, '2026-02-28'], [2024, 1, '2024-02-29'], [2026, 2, '2026-03-31'], [2026, 12, '2027-01-31']])('vencimiento %s/%s', (a, m, fecha) => expect(vencimiento(a, m)).toBe(fecha));
  test('excepción autorizada explícita y sin inventar feriados', () => { expect(vencimiento(2026, 9, '2026-11-02')).toBe('2026-11-02'); expect(() => vencimiento(2026, 13)).toThrow(); });
  test('fecha de recepción según Bolivia', () => expect(diaBolivia('2026-11-01T02:00:00Z')).toBe('2026-10-31'));
  test('31 de octubre puntual y 1 de noviembre tardío; la revisión tardía no cambia la presentación', () => {
    const d = { diaPresentacion: '2026-10-31', fechaLimite: '2026-10-31' };
    expect(situacion(d, null)).toMatchObject({ fueraPlazo: false, pago: 'Pago pendiente de acreditación' });
    expect(situacion({ ...d, diaPresentacion: '2026-11-01' }, null).presentacionTardia).toBe(true);
    expect(situacion(d, { fechaPago: '2026-11-01' })).toMatchObject({ presentacionTardia: false, pagoTardio: true, fueraPlazo: true });
  });
  test('importes exactos y rechazo de redondeo implícito', () => { expect(dinero('999999999999.99')).toBe('999999999999.99'); expect(dinero('330')).toBe('330.00'); expect(() => dinero('0.001')).toThrow(); expect(() => dinero('-1')).toThrow(); });
  test('los archivos no verifican los requisitos y liquidación sólo aplica en mora', () => {
    const d = { estado: 'PENDIENTE', diaPresentacion: '2026-10-31', fechaLimite: '2026-10-31', datos: {}, documentos: [{ tipo: 'COT01' }], verificaciones: [] };
    expect(requisitos(d).filter(r => r.aplica)).toHaveLength(5);
    expect(requisitos(d)[0].verificado).toBe(false);
    expect(impedimentos(d)).toContain(mensajeDocumentosPendientes);
    expect(requisitos({ ...d, diaPresentacion: '2026-11-01' }).filter(r => r.aplica)).toHaveLength(6);
  });
  test('interpreta resultados históricos inequívocos sin convertir los pendientes en decisiones', () => {
    const d = { estado: 'PENDIENTE', diaPresentacion: '2026-10-31', fechaLimite: '2026-10-31', datos: {}, verificaciones: [
      { tipo: 'COT01', presentado: true, observaciones: 'Presentado' },
      { tipo: 'PLANILLAS', faltante: true, observaciones: '   ' },
      { tipo: 'GESTORA', inconsistencia: true, observaciones: 'Dato incorrecto' },
      { tipo: 'PAGO_GESTORA', verificado: true },
    ] };
    const resultados = Object.fromEntries(requisitos(d).map(r => [r.tipo, r.estadoRevision]));
    expect(resultados).toMatchObject({ COT01: 'EN_REVISION', PLANILLAS: 'EN_REVISION', GESTORA: 'RECHAZADO', PAGO_GESTORA: 'ACEPTADO' });
  });
  test('adaptador legado no inventa recibos, funcionarios ni pagos y preserva total', () => {
    const d = desdePlanilla({ id: 3, observaciones: 'Trámite: CUT-REAL-3', empresaId: 2, empresa: { razonSocial: 'Empresa', nit: '12' }, periodoGestion: 2026, periodoMes: 9,
      fechaPresentacion: new Date('2026-11-01'), creadoEn: new Date('2026-10-15'), numeroEmpleados: 1, estado: 'PRESENTADA', totalAporte: '330.01', detalles: [] });
    expect(d).toMatchObject({ estado: 'PENDIENTE', total: '330.01', fueraPlazo: true, datos: { codigoPatronal: null, horaRecepcionDisponible: false } });
    expect(d.pagoVerificado).toBeUndefined(); expect(d.decision).toBeUndefined();
  });
});
