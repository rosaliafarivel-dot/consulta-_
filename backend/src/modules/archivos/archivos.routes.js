const { Router } = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./archivos.controller');
const { UPLOADS_DIR } = require('./archivos.service');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const nombreSeguro = `${crypto.randomUUID()}${path.extname(file.originalname).slice(0, 10)}`;
    cb(null, nombreSeguro);
  },
});

const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, upload.single('file'), controller.subir);
router.get('/:id', authJwt, controller.descargar);
router.delete('/:id', authJwt, controller.eliminar);

module.exports = router;
