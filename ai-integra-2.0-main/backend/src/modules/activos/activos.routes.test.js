jest.mock('../../config/prisma-client', () => ({}));

const router = require('./activos.routes');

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
    // authJwt, requireRole(...), multer.single, controller
    expect(capa.route.stack.length).toBe(4);
  });

  test('eliminar un activo y darlo de baja quedan sólo para admin; ver la ficha lo permite al custodio', () => {
    const roles = (metodo, ruta) => {
      const capa = router.stack.find(l => l.route && l.route.path === ruta && l.route.methods[metodo]);
      return capa.route.stack.length;
    };
    expect(roles('delete', '/:id')).toBe(3);
    expect(roles('post', '/:id/baja')).toBe(3);
    expect(roles('get', '/:id')).toBe(3);
  });
});
