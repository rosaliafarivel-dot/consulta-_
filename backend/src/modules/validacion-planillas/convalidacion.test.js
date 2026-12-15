const { consultar, exigir, trabajadoresDe } = require('./convalidacion');
const identidad = { tipoDocumento: 'CI', numeroDocumento: '000119', complemento: '1A', nombres: 'Maria', primerApellido: 'Perez', segundoApellido: '' };
const fila = { id: 'fila-1', hoja: 'Planilla', fila: 2, celdas: {}, invalidas: [], datos: { ...identidad, diasPagados: 30, haberBasico: 3500 } };
const empresa = { id: 1, tipoEmpleador: 'PUBLICO' };
const portal = { empresaId: 1, numeroPatronal: '900-01-0001' };
function base() {
  return {
    accesoPortal: { findUnique: jest.fn().mockResolvedValue(portal) },
    portalPlanillaValidacion: { findFirst: jest.fn().mockResolvedValue({ id: 'borrador', version: 2, estado: 'VALIDADA', filas: [fila], periodo: '2026-01', actualizadoEn: new Date('2026-02-01'), nombreArchivo: 'planilla.xlsx' }) },
    declaracionGestion: { findFirst: jest.fn().mockResolvedValue(null) },
    afiliacion: { findMany: jest.fn().mockResolvedValue([{ id: 1, estado: 'ACTIVA', numeroPatronal: portal.numeroPatronal, fechaInicio: new Date('2025-01-01'), fechaFin: null, persona: { id: 1, ...identidad } }]) },
  };
}
const solicitud = () => ({ gestion: 2026, mes: 1, convalidacion: { id: 'borrador', version: 2 }, trabajadores: trabajadoresDe([fila]) });
test('busca exclusivamente por empresa, patronal y periodo y entrega la version mas reciente', async () => {
  const db = base(); const ficha = await consultar(db, portal, '2026-01');
  expect(db.portalPlanillaValidacion.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { ...portal, periodo: '2026-01' }, orderBy: [{ actualizadoEn: 'desc' }, { id: 'desc' }] }));
  expect(ficha).toMatchObject({ estado: 'VALIDADA', version: 2, trabajadores: [{ ci: '000119-1A', haberBasico: 3500 }] });
});
test('empresa publica sin archivo queda bloqueada', async () => {
  const db = base(); db.portalPlanillaValidacion.findFirst.mockResolvedValue(null);
  await expect(exigir(db, empresa, solicitud())).rejects.toMatchObject({ status: 422, code: 'convalidacion_requerida' });
});
test('revalida contra Afiliaciones aunque el borrador antes figuraba validado (VIGENCIA_PERDIDA)', async () => {
  const db = base(); db.afiliacion.findMany.mockResolvedValue([]);
  const ficha = await consultar(db, portal, '2026-01');
  expect(ficha.estado).toBe('VIGENCIA_PERDIDA');
  expect(ficha.observaciones.length).toBeGreaterThan(0);
  await expect(exigir(db, empresa, solicitud())).rejects.toMatchObject({ status: 422 });
});
test.each(['haberBasico', 'diasPagados', 'bonoAntiguedad', 'trabajoExtraordinario', 'otrosBonos', 'ci', 'apellidosNombres', 'tipoPersonal'])('impide modificar %s despues de validar', async campo => {
  const payload = solicitud(); payload.trabajadores[0][campo] = typeof payload.trabajadores[0][campo] === 'number' ? 1 : 'OTRO';
  await expect(exigir(base(), empresa, payload)).rejects.toMatchObject({ status: 422, code: 'planilla_modificada' });
});
test('impide utilizar una version anterior y otra planilla', async () => {
  for (const referencia of [{ id: 'otra', version: 2 }, { id: 'borrador', version: 1 }, undefined]) {
    await expect(exigir(base(), empresa, { ...solicitud(), convalidacion: referencia })).rejects.toMatchObject({ status: 409 });
  }
});
test('una nueva presentacion rechazada exige validar nuevamente, conservando el borrador', async () => {
  const db = base(); db.declaracionGestion.findFirst.mockResolvedValue({ decision: { fecha: new Date('2026-02-02') } });
  expect((await consultar(db, portal, '2026-01')).estado).toBe('REVALIDACION_REQUERIDA');
});
test('privadas conservan el flujo sin requisito de Excel', async () => {
  const db = base(); expect(await exigir(db, { ...empresa, tipoEmpleador: 'PRIVADO' }, {})).toBeNull();
  expect(db.portalPlanillaValidacion.findFirst).not.toHaveBeenCalled();
});
test('no acepta una nomina vacia ni filas duplicadas', async () => {
  for (const trabajadores of [[], [...solicitud().trabajadores, ...solicitud().trabajadores]]) {
    await expect(exigir(base(), empresa, { ...solicitud(), trabajadores })).rejects.toMatchObject({ status: 422 });
  }
});
