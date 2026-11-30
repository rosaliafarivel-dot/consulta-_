const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION, ROLES_SOLO_ADMIN, ROL_CUSTODIO } = require('../../utils/activos');
const controller = require('./activos.controller');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const { UPLOADS_DIR } = require('../archivos/archivos.service');

// Las fotos comparten el almacén de archivos de INTEGRA (uploads/), con nombre aleatorio.
const subida = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).slice(0, 10)}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

const gestion = [authJwt, requireRole(...ROLES_GESTION)];
const soloAdmin = [authJwt, requireRole(...ROLES_SOLO_ADMIN)];
// El custodio sólo ve lo que tiene a su cargo: «Mis activos» y la ficha de esos activos.
const lectura = [authJwt, requireRole(...ROLES_GESTION, ROL_CUSTODIO)];

// Las rutas fijas van antes que /:id, si no `catalogo` o `salidas` se leen como un id.
router.get('/catalogo', ...gestion, controller.catalogo);
router.get('/resumen', ...gestion, controller.resumen);
router.get('/reportes/por-area', ...gestion, controller.reportePorArea);
router.get('/mis-activos', ...lectura, controller.misActivos);
router.get('/fotos/:fotoId', ...lectura, controller.verFoto);
router.delete('/fotos/:fotoId', ...gestion, controller.zonaDeLaFoto, controller.eliminarFoto);

// Catálogos simples: categorías, zonas y áreas comparten forma.
for (const nombre of ['categorias', 'zonas', 'areas']) {
  router.get(`/${nombre}`, ...gestion, controller.listarCatalogo(nombre));
  router.post(`/${nombre}`, ...gestion, controller.crearCatalogo(nombre));
  router.put(`/${nombre}/:id`, ...gestion, controller.actualizarCatalogo(nombre));
  router.delete(`/${nombre}/:id`, ...gestion, controller.eliminarCatalogo(nombre));
}

router.get('/custodios', ...gestion, controller.listarCustodios);
router.post('/custodios', ...gestion, controller.crearCustodio);
router.put('/custodios/:id', ...gestion, controller.actualizarCustodio);
router.delete('/custodios/:id', ...gestion, controller.eliminarCustodio);

router.get('/salidas', ...gestion, controller.listarSalidas);
router.post('/salidas/:salidaId/retorno', ...gestion, controller.zonaDeLaSalida, controller.registrarRetorno);

router.post('/asignar-multiple', ...gestion, controller.asignarMultiple);

router.get('/', ...gestion, controller.listar);
router.post('/', ...gestion, controller.crear);
router.get('/:id', ...lectura, controller.obtener);
router.put('/:id', ...gestion, controller.zonaDelActivo, controller.actualizar);
router.delete('/:id', ...soloAdmin, controller.zonaDelActivo, controller.eliminar);
router.post('/:id/asignar', ...gestion, controller.zonaDelActivo, controller.asignar);
router.post('/:id/devolver', ...gestion, controller.zonaDelActivo, controller.devolver);
router.post('/:id/salidas', ...gestion, controller.zonaDelActivo, controller.registrarSalida);
router.post('/:id/baja', ...soloAdmin, controller.zonaDelActivo, controller.darDeBaja);
router.get('/:id/fotos', ...lectura, controller.listarFotos);
router.post('/:id/fotos', ...gestion, controller.zonaDelActivo, subida.single('file'), controller.subirFoto);

module.exports = router;
