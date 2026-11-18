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
