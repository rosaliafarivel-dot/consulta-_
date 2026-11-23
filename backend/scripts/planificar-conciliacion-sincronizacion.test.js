const { generarPlan } = require('./planificar-conciliacion-sincronizacion');
const fila = (clave, contenido, contenidoSinSede = contenido) => ({ clave, contenido, contenidoSinSede });
const informe = huellas => ({ formato: 1, servidor: { base: 'copia' },
  sedes: [{ id: 18, nombre: 'Hospital', departamento: 'La Paz', estado: 'activo' }],
  modelos: [{ modelo: 'Persona', tabla: 'personas', pk: ['id'], estado: 'revisado', huellas }] });

test('separa diferencias sin elegir ganadores ni permitir la aplicación', () => {
  const a = informe([fila('igual','a'),fila('sede','b','estable'),fila('otro','antes'),fila('principal','x')]);
  const b = informe([fila('igual','a'),fila('sede','c','estable'),fila('otro','despues'),fila('hospital','y')]);
  const p = generarPlan(a,b);
  expect(p.resumen).toMatchObject({ iguales: 1, soloSede: 1, otrosCambios: 1, soloPrincipal: 1, soloHospital: 1 });
  expect(p.autorizaAplicacion).toBe(false);
  expect(p.hospitalContieneDatosReales).toBe(true);
  expect(p.tablas[0].aplicacionAutomatica).toBe(false);
});

test('rechaza sedes divergentes, informes antiguos y claves duplicadas', () => {
  const a = informe([]), b = informe([]);
  b.sedes[0].id = 16;
  expect(() => generarPlan(a,b)).toThrow(/alinear/);
  expect(() => generarPlan(informe([{ clave:'1',contenido:'a' }]),informe([]))).toThrow(/huellas/);
  expect(() => generarPlan(informe([fila('1','a'),fila('1','b')]),informe([]))).toThrow(/repetidas/);
});

test('no omite modelos exclusivos ni trata los catálogos sin huellas como iguales', () => {
  const a = informe([]), b = informe([]);
  b.modelos.push({ ...b.modelos[0], modelo: 'Otro' });
  expect(() => generarPlan(a,b)).toThrow(/ausente/);
  a.modelos[0].compartidoEnAplicacion = true;
  expect(generarPlan(a,informe([])).tablas[0].estado).toBe('revisar_catalogo_y_referencias');
});
