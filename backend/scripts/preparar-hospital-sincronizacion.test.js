const catalogo = JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname, '../../deploy/sincronizacion/principal-sedes.json'), 'utf8'));
const { validarCatalogo, correspondencias, generarSql } = require('./lib/alinear-sedes-sincronizacion');
const { opciones, validarDestino } = require('./preparar-hospital-sincronizacion');

test('reconoce el ciclo Hospital 16 a 18 sin convertir Oficina Nacional en hospital', () => {
  const actuales = catalogo.sedes.map(s => ({ ...s, id: s.id === 16 ? 18 : s.id === 18 ? 16 : s.id }));
  const mapa = correspondencias(catalogo, actuales);
  expect(mapa.find(m => m.destino === 18).origen).toBe(16);
  expect(mapa.find(m => m.destino === 16).origen).toBe(18);
  expect(actuales.find(s => s.id === 16).nombre).toContain('Hospital');
});

test('rechaza ambigüedad, identidades faltantes y ocupantes desconocidos', () => {
  expect(() => validarCatalogo({ ...catalogo, sedes: [...catalogo.sedes.slice(1), catalogo.sedes[1]] })).toThrow();
  expect(() => correspondencias(catalogo, catalogo.sedes.slice(1))).toThrow();
  expect(() => correspondencias(catalogo, [...catalogo.sedes.map(s => ({ ...s, id: s.id + 100 })),
    { id: 16, nombre: 'Hospital desconocido' }])).toThrow(/no reconocida/);
});

test('simula por defecto; la clasificación y permutación son una sola transacción', () => {
  const sql = generarSql(catalogo);
  expect((sql.match(/^BEGIN;$/gm) || []).length).toBe(1);
  expect(sql.trim().endsWith('ROLLBACK;')).toBe(true);
  expect(sql).not.toMatch(/^COMMIT;$/m);
  expect(sql).toContain('SET stb_id=r.temporal');
  expect(sql).toContain('SET stb_id=r.destino');
  expect(generarSql(catalogo, { aplicar: true }).trim().endsWith('COMMIT;')).toBe(true);
});

test('protege Windows y rechaza copias que señalen al origen o perfiles centrales', () => {
  const url = new URL('postgresql://usuario:clave@localhost:5432/integra');
  const sucursal = { INTEGRA_PERFIL_SERVIDOR: 'sucursal', SERVIDOR_PRINCIPAL_HABILITADO: '0' };
  expect(() => validarDestino({ base: 'integra' }, url, sucursal, 'win32')).toThrow(/Windows/);
  expect(() => validarDestino({ base: 'integra', copia: true }, url, sucursal, 'linux')).toThrow();
  expect(() => validarDestino({ base: 'integra' }, url, {}, 'linux')).toThrow(/perfil/);
  expect(validarDestino({ base: 'integra_revision_sedes_piloto', copia: true }, url, {}, 'win32')).toBe('integra_revision_sedes_piloto');
  expect(validarDestino({ base: 'integra' }, url, sucursal, 'linux')).toBe('integra');
});

test('comandos ambiguos se rechazan', () => {
  expect(opciones(['--base', 'integra']).aplicar).toBe(false);
  expect(() => opciones(['--verificar-principal', '--aplicar'])).toThrow();
  expect(() => opciones(['--base', '--aplicar'])).toThrow();
  expect(() => opciones(['--simular', '--aplicar'])).toThrow();
  expect(() => opciones(['--base', 'uno', '--base', 'dos'])).toThrow();
  expect(() => opciones(['--diagnostico', 'informe.json', '--aplicar'])).toThrow();
});
