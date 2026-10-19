const { Router } = require('express');
const multer = require('multer');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./ia.controller');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

const router = Router();

router.post('/extraer', authJwt, controller.extraer);
router.post('/voz/transcribir', authJwt, upload.single('file'), controller.transcribir);

module.exports = router;
