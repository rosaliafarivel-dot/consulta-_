const { habilitado } = require('./servidor-principal-local');
const base = { variables: {
  DATABASE_URL: 'postgresql://usuario:clave@localhost:5432/integra', NODE_ENV: 'development',
  SERVIDOR_PRINCIPAL_LOCAL: '1', SERVIDOR_PRINCIPAL_EQUIPO: 'equipo-desarrollo', SERVIDOR_PRINCIPAL_BASE: 'integra',
}, plataforma: 'win32', equipo: 'equipo-desarrollo' };

test('solo habilita la base local configurada en el equipo de desarrollo', () => {
  expect(habilitado(base)).toBe(true);
  expect(habilitado({...base, plataforma:'linux'})).toBe(false);
  expect(habilitado({...base, equipo:'otro-servidor'})).toBe(false);
  for (const cambios of [
    {NODE_ENV:'production'}, {SERVIDOR_PRINCIPAL_LOCAL:'0'}, {SERVIDOR_PRINCIPAL_BASE:'otra_base'},
    {DATABASE_URL:'postgresql://usuario:clave@servidor-remoto:5432/integra'},
  ]) expect(habilitado({...base, variables:{...base.variables,...cambios}})).toBe(false);
});


const produccion = { plataforma: 'linux', equipo: 'central-linux', variables: {
  DATABASE_URL: 'postgresql://usuario:clave@postgres-interno:5432/integra_central', NODE_ENV: 'production',
  INTEGRA_PERFIL_SERVIDOR: 'principal', SERVIDOR_PRINCIPAL_HABILITADO: '1', SERVIDOR_PRINCIPAL_BASE: 'integra_central',
} };
test('habilita el principal Linux con configuración explícita de perfil y base', () => {
  expect(habilitado(produccion)).toBe(true);
  expect(habilitado({ ...produccion, equipo: 'contenedor-nuevo' })).toBe(true);
});
test.each([
  { INTEGRA_PERFIL_SERVIDOR: 'sucursal' }, { INTEGRA_PERFIL_SERVIDOR: undefined },
  { SERVIDOR_PRINCIPAL_HABILITADO: '0' }, { SERVIDOR_PRINCIPAL_BASE: 'otra_base' },
  { SERVIDOR_PRINCIPAL_BASE: undefined }, { DATABASE_URL: 'invalida' },
])('rechaza perfiles de sucursal y configuración incompleta o deshabilitada %j', cambios => {
  expect(habilitado({ ...produccion, variables: { ...produccion.variables, ...cambios } })).toBe(false);
});
test('un apagado explícito tiene prioridad sobre el modo Windows existente', () => {
  expect(habilitado({ ...base, variables: { ...base.variables, SERVIDOR_PRINCIPAL_HABILITADO: '0' } })).toBe(false);
});


describe('activación SQL', () => {
  const { diagnosticar } = require('./servidor-principal-local');
  const configuracionBase = { perfil: 'principal', habilitado: true, base_datos: 'integra_central', base_actual: 'integra_central' };
  const variables = { DATABASE_URL: produccion.variables.DATABASE_URL, NODE_ENV: 'production' };
  test('permite activar en Linux sin depender del .env de la terminal', () => {
    expect(diagnosticar({ variables, plataforma: 'linux', configuracionBase })).toMatchObject({ habilitado: true, perfil: 'principal', origen: 'sql' });
  });
  test('un perfil sucursal o apagado explícito prevalece sobre SQL', () => {
    for (const cambio of [{ INTEGRA_PERFIL_SERVIDOR: 'sucursal' }, { SERVIDOR_PRINCIPAL_HABILITADO: '0' }]) {
      expect(diagnosticar({ variables: { ...variables, ...cambio }, configuracionBase }).habilitado).toBe(false);
    }
  });
  test('rechaza una configuración SQL deshabilitada o de otra base', () => {
    for (const cambio of [{ habilitado: false }, { perfil: 'sucursal' }, { base_datos: 'otra' }, { base_actual: 'otra' }]) {
      expect(diagnosticar({ variables, configuracionBase: { ...configuracionBase, ...cambio } }).habilitado).toBe(false);
    }
  });
});
