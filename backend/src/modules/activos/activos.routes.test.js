jest.mock('../../config/prisma-client', () => ({}));

const router = require('./activos.routes');
const controller = require('./activos.controller');

const rutas = router.stack.filter(l => l.route).map(l => `${Object.keys(l.route.methods)[0].toUpperCase()} ${l.route.path}`);

describe('rutas de activos', () => {
  test('las rutas fijas se declaran antes que /:id (si no, "fotos" o "salidas" se leerían como id)', () => {
    const idxId = rutas.indexOf('GET /:id');
    for (const fija of ['GET /catalogo', 'GET /resumen', 'GET /mis-activos', 'GET /fotos/:fotoId', 'GET /salidas', 'GET /custodios']) {
      expect(rutas).toContain(fija);
      expect(rutas.indexOf(fija)).toBeLessThan(idxId);
    }
  });

  test('exponen fotos: listar, subir, ver y eliminar', () => {
    expect(rutas).toEqual(expect.arrayContaining([
      'GET /:id/fotos', 'POST /:id/fotos', 'GET /fotos/:fotoId', 'DELETE /fotos/:fotoId',
    ]));
  });

  test('subir foto exige gestión y pasa por multer antes del controller', () => {
    const capa = router.stack.find(l => l.route && l.route.path === '/:id/fotos' && l.route.methods.post);
    expect(capa.route.stack[2].handle).toBe(controller.zonaDelActivo);
    expect(capa.route.stack[4].handle).toBe(controller.subirFoto);
  });

  test('eliminar un activo y darlo de baja quedan sólo para admin; ver la ficha lo permite al custodio', () => {
    const permite = (metodo, ruta, rolCodigo) => {
      const capa = router.stack.find(l => l.route && l.route.path === ruta && l.route.methods[metodo]);
      const next = jest.fn();
      capa.route.stack[1].handle({ usuario: { rolCodigo } }, {}, next);
      return next.mock.calls[0][0] === undefined;
    };
    for (const rol of ['admin', 'encargado_activos', 'custodio_activos']) {
      expect(permite('delete', '/:id', rol)).toBe(rol === 'admin');
      expect(permite('post', '/:id/baja', rol)).toBe(rol === 'admin');
      expect(permite('get', '/:id', rol)).toBe(true);
    }
  });
});
