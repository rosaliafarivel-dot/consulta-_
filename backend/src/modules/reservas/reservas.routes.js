const { Router } = require('express');
const multer = require('multer');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./reservas.controller');
const importacion = require('./importacion.controller');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const router = Router();

router.get('/importacion/plantilla-medicos-consultorios', authJwt, importacion.descargarPlantillaMedicosConsultorios);
router.get('/importacion/plantilla-horarios', authJwt, importacion.descargarPlantillaHorarios);
router.post('/importacion/medicos-consultorios/validar', authJwt, upload.single('archivo'), importacion.validarMedicosConsultorios);
router.post('/importacion/medicos-consultorios/importar', authJwt, upload.single('archivo'), importacion.importarMedicosConsultorios);
router.post('/importacion/horarios/validar', authJwt, upload.single('archivo'), importacion.validarHorarios);
router.post('/importacion/horarios/importar', authJwt, upload.single('archivo'), importacion.importarHorarios);

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.patch('/:id/estado', authJwt, controller.actualizarEstado);
router.patch('/:id/reprogramar', authJwt, controller.reprogramar);

module.exports = router;
