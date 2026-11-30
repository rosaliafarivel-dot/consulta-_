jest.mock('./auth.service', () => ({ iniciarSesion: jest.fn() }));
const servicio = require('./auth.service');
const { login } = require('./auth.controller');
test('login usa para auditoría la sede validada, no la histórica ni la enviada sin validar', async () => {
  const resultado = { usuario: { srs_id: 71, srs_establecimiento_id: 99 },
    rol: { rls_id: 1, rls_codigo: 'admin' }, establecimientoId: 16, alcanceDatos: 'sede', token: 'NO_COMPARTIR' };
  servicio.iniciarSesion.mockResolvedValue(resultado);
  const req = { body: { usuario: 'prueba', contrasena: 'prueba', establecimientoId: 123 } };
  await new Promise((resolve, reject) => login(req, { json: datos => {
    expect(datos.data).toBe(resultado); resolve();
  } }, reject));
  expect(req.usuario).toEqual({ id: 71, rolId: 1, rolCodigo: 'admin', establecimientoId: 16, alcanceDatos: 'sede' });
});
test('un login rechazado no atribuye al solicitante una identidad o sede', async () => {
  servicio.iniciarSesion.mockRejectedValue(Error('CREDENCIALES_INVALIDAS'));
  const req = { body: { usuario: 'prueba', contrasena: 'incorrecta', establecimientoId: 16 } };
  await new Promise(resolve => login(req, { json: () => { throw Error('NO_DEBE_RESPONDER_OK'); } }, resolve));
  expect(req.usuario).toBeUndefined();
});
