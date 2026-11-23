const { comparar, describirModelo } = require('./revisar-sincronizacion');

const informe = (huellas, id = 18) => ({ formato: 1, etiqueta: 'prueba', esquema: { huella: 'esquema' },
  migraciones: [], sedes: [{ id, nombre: 'Hospital Obrajes', departamento: 'La Paz' }],
  modelos: [{ modelo: 'Persona', estado: 'revisado', total: String(huellas.length), huellas }] });

test('señala IDs divergentes y claves exclusivas sin elegir ganador ni autorizar la fusión', () => {
  const a = informe([{ clave: '1', contenido: 'igual' }, { clave: '2', contenido: 'central' }, { clave: '3', contenido: 'solo-a' }]);
  const b = informe([{ clave: '1', contenido: 'igual' }, { clave: '2', contenido: 'hospital' }, { clave: '4', contenido: 'solo-b' }]);
  const resultado = comparar(a, b);
  expect(resultado.autorizaSincronizacion).toBe(false);
  expect(resultado.tablas[0]).toMatchObject({ mismoIdMismoContenido: 1, mismoIdContenidoDiferente: 1, clavesSoloA: 1, clavesSoloB: 1, requiereRevision: true });
  expect(a.modelos[0].huellas[1].contenido).toBe('central');
  expect(b.modelos[0].huellas[1].contenido).toBe('hospital');
});

test('advierte establecimientos equivalentes con IDs diferentes y esquema incompatible', () => {
  const a = informe([], 18), b = informe([], 2);
  b.esquema.huella = 'otro';
  const resultado = comparar(a, b);
  expect(resultado.mismoEsquema).toBe(false);
  expect(resultado.sedes[0].distintoId).toBe(true);
  expect(resultado.autorizaSincronizacion).toBe(false);
});

test('usa columnas físicas y claves compuestas declaradas en Prisma', () => {
  expect(describirModelo({ name: 'Ejemplo', dbName: 'ejemplos', primaryKey: { fields: ['personaId', 'tipo'] }, fields: [
    { name: 'personaId', dbName: 'per_id', kind: 'scalar' },
    { name: 'tipo', kind: 'scalar' },
    { name: 'sedeId', dbName: 'sede_establecimiento_id', kind: 'scalar' },
  ] })).toMatchObject({ tabla: 'ejemplos', pk: ['per_id', 'tipo'], columnaSede: 'sede_establecimiento_id' });
});

test('no confunde asignación de sede con cambios en otros campos ni inventa evidencia en informes antiguos', () => {
  const a = informe([{ clave: '1', contenido: 'nacional', contenidoSinSede: 'persona' },
    { clave: '2', contenido: 'antes', contenidoSinSede: 'antes' }]);
  const b = informe([{ clave: '1', contenido: 'sin-asignar', contenidoSinSede: 'persona' },
    { clave: '2', contenido: 'despues', contenidoSinSede: 'despues' }]);
  expect(comparar(a, b).tablas[0]).toMatchObject({ paresConHuellaSinSede: 2, mismoIdDifiereSoloSede: 1, requiereRevision: true });
  expect(comparar(informe([{ clave: '1', contenido: 'a' }]), informe([{ clave: '1', contenido: 'b' }])).tablas[0].mismoIdDifiereSoloSede).toBeNull();
});

test('marca como revisión las claves exclusivas aunque no haya filas comunes diferentes', () => {
  expect(comparar(informe([]), informe([{ clave: 'nuevo', contenido: 'dato' }])).tablas[0].requiereRevision).toBe(true);
});
