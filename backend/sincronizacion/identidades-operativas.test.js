const crypto = require('node:crypto');
const { construir, verificarOrigen, firmar } = require('./preparar-identidades-operativas');
const clave = Buffer.alloc(32, 1);
function datos() {
  const p = { id: 1, tipoDocumento: 'CI', numeroDocumento: '100', complemento: null, nombres: 'PRUEBA',
    primerApellido: 'UNO', segundoApellido: null, fechaNacimiento: '2000-01-01', sexo: 'F', matricula: null };
  const empleado = { id: 7, ci: '200', nombres: 'NOMBRE', apellidos: 'PRUEBA' };
  const contrato = { id: 12, empleadoId: 7, numero: 'LAB-1', fechaInicio: '2026-01-01', salario: 10, tipo: 'FIJO' };
  const principal = { Persona: [p], PersonalEmpleado: [empleado], ContratoPersonal: [contrato] };
  const hospital = { Persona: [{ ...p, id: 66 }], PersonalEmpleado: [{ ...empleado, id: 30 }],
    ContratoPersonal: [{ ...contrato, id: 40, empleadoId: 30, tipo: 'EVENTUAL', salario: 20 }] };
  const actual = JSON.parse(JSON.stringify(principal));
  const mapas = [{ modelo: 'Persona', original: [66], destino: [1] }, { modelo: 'PersonalEmpleado', original: [30], destino: [7] },
    { modelo: 'ContratoPersonal', original: [40], destino: [12] }];
  return { principal, hospital, actual, mapas };
}
function plan(d) { return construir(d.principal, d.hospital, d.actual, d.mapas, clave); }
test('traduce IDs distintos ya conciliados y no decide salarios o tipos contractuales', () => {
  const r = plan(datos());
  expect(r.plan).toHaveLength(3); expect(r.pendientes).toEqual([]);
  expect(r.plan.find(x => x.modelo === 'PersonalEmpleado')).toMatchObject({ idHospital: 30, idPrincipal: 7 });
  const texto = JSON.stringify(r.plan);
  expect(texto).not.toContain('salario'); expect(texto).not.toContain('EVENTUAL'); expect(texto).not.toContain('PRUEBA');
});
test('no reutiliza en la base viva los IDs asignados únicamente en la copia', () => {
  const d = datos(); d.mapas[0].destino = [500]; d.actual.Persona.push({ ...d.principal.Persona[0], id: 500 });
  expect(plan(d).pendientes[0].motivo).toBe('REQUIERE_CARGA_NUEVA');
});
test('mantiene distintas las personas 109 y 111 aunque sus IDs se repitan', () => {
  for (const id of [109, 111]) {
    const d = datos(); d.hospital.Persona[0].id = id; d.mapas[0].original = [id];
    expect(plan(d).pendientes[0].motivo).toBe('DISTINTAS_POR_DECISION');
  }
});
test('bloquea cambios de identidad posteriores al corte, pero permite cambios de teléfono', () => {
  const d = datos(); d.actual.Persona[0].telefono = 'NUEVO';
  expect(plan(d).plan).toHaveLength(3);
  d.actual.Persona[0].numeroDocumento = 'OTRO';
  expect(plan(d).pendientes[0].motivo).toBe('IDENTIDAD_PRINCIPAL_CAMBIO_DESDE_CORTE');
});
test('sin documento ni matrícula no inventa una correspondencia de persona', () => {
  const d = datos(); for (const x of [d.principal, d.hospital, d.actual]) x.Persona[0].numeroDocumento = null;
  expect(plan(d).pendientes[0].motivo).toBe('SIN_IDENTIDAD_FUERTE');
});
test('un contrato no puede aprobarse si la identidad de su empleado está pendiente', () => {
  const d = datos(); d.actual.PersonalEmpleado[0].nombres = 'CAMBIO';
  const r = plan(d);
  expect(r.pendientes.some(x => x.modelo === 'ContratoPersonal' && x.motivo === 'EMPLEADO_SIN_IDENTIDAD_VERIFICABLE')).toBe(true);
});
test('admite las tres decisiones CI y sus tipos históricos sólo como guardas para revisar en Mercury', () => {
  const r = plan(datos()).plan.find(x => x.modelo === 'Persona');
  expect(r.hospitalEsperados).toHaveLength(2);
  expect(r.hospitalEsperados[0]).not.toBe(r.hospitalEsperados[1]);
});
test('rechaza mapas ambiguos en vez de fusionar identidades', () => {
  const d = datos(); d.mapas.push({ ...d.mapas[0] });
  expect(() => plan(d)).toThrow('MAPA_AMBIGUO');
});
function documento(d) {
  const cuerpo = { formato: 1, etapa: 'REQUIERE_VERIFICACION_EN_MERCURY',
    huellaClave: crypto.createHash('sha256').update(clave).digest('hex'), identidades: plan(d).plan };
  return { cuerpo, firma: firmar(clave, cuerpo) };
}
test('Mercury confirma sólo correspondencias firmadas y coincidentes con su base actual', () => {
  const d = datos();
  expect(verificarOrigen(documento(d), d.hospital, clave)).toMatchObject({ rechazadas: [], aceptadas: expect.any(Array) });
  expect(verificarOrigen(documento(d), d.hospital, clave).aceptadas).toHaveLength(3);
});
test('no acepta un plan alterado durante el traslado', () => {
  const d = datos(), doc = documento(d); doc.cuerpo.identidades[0].idPrincipal = 999;
  expect(() => verificarOrigen(doc, d.hospital, clave)).toThrow('FIRMA_DE_PLAN_INVALIDA');
});
test('el mismo ID de Mercury con otro documento queda pendiente', () => {
  const d = datos(), doc = documento(d); d.hospital.Persona[0].numeroDocumento = 'OTRA PERSONA';
  expect(verificarOrigen(doc, d.hospital, clave).rechazadas).toContainEqual({ modelo: 'Persona', idHospital: 66, motivo: 'IDENTIDAD_HOSPITAL_CAMBIO' });
});
test('un cambio de identidad del empleado en Mercury bloquea también su contrato', () => {
  const d = datos(), doc = documento(d); d.hospital.PersonalEmpleado[0].nombres = 'OTRO';
  const r = verificarOrigen(doc, d.hospital, clave);
  expect(r.rechazadas.some(c => c.modelo === 'ContratoPersonal' && c.motivo === 'EMPLEADO_PENDIENTE')).toBe(true);
});
test('la decisión CI permite comprobar el tipo histórico CIE de Mercury sin modificarlo', () => {
  const d = datos(), doc = documento(d); d.hospital.Persona[0].tipoDocumento = 'CIE';
  expect(verificarOrigen(doc, d.hospital, clave).aceptadas.some(c => c.modelo === 'Persona')).toBe(true);
  expect(d.hospital.Persona[0].tipoDocumento).toBe('CIE');
});
