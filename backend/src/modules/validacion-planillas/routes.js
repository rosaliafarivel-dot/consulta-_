const { Router } = require('express');
const multer = require('multer');
const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');
const { MAX_BYTES, ETIQUETAS_CAMPOS } = require('./excel');
const servicio = require('./borradores');

const router = Router();
const subir = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 2, fieldSize: 512, parts: 4 },
}).single('archivo');
const procesos = new Set();
const tipoXlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

router.use((req, res, next) => {
  if (req.portal.contextoEmpresa !== 'PUBLICO') {
    return next(new ApiError(403, 'solo_empresa_publica', 'La validación de planilla salarial está habilitada únicamente para empresas públicas.'));
  }
  next();
});

function limitarSubida(req, res, next) {
  const id = req.portal.empresaId;
  if (procesos.has(id) || procesos.size >= 4) {
    return next(new ApiError(429, 'procesamiento_ocupado', 'Hay archivos en procesamiento. Reintente en unos momentos.'));
  }
  procesos.add(id);
  const liberar = () => {
    res.off('finish', liberar);
    res.off('close', liberar);
    procesos.delete(id);
  };
  res.once('finish', liberar);
  res.once('close', liberar);
  subir(req, res, err => next(err ? new ApiError(
    err.code === 'LIMIT_FILE_SIZE' ? 413 : 422,
    'carga_xlsx_invalida', 'Envíe un solo archivo XLSX de hasta 5 MB con los campos solicitados.',
  ) : undefined));
}

const responder = (operacion) => asyncHandler(async (req, res) => {
  try {
    res.json({ data: await operacion(req) });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error('[validacion-planillas]', err.code ?? err.name);
    throw new ApiError(500, 'validacion_no_disponible', 'No se pudo completar la operación del validador. El borrador conserva la última versión guardada.');
  }
});

const enviarXlsx = (nombre, operacion) => asyncHandler(async (req, res) => {
  try {
    const buffer = await operacion(req);
    res.type(tipoXlsx).attachment(nombre).send(buffer);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error('[validacion-planillas]', err.code ?? err.name);
    throw new ApiError(500, 'xlsx_no_disponible', 'No se pudo generar el archivo Excel.');
  }
});

router.get('/plantilla', enviarXlsx('plantilla-planilla-salarial-sigep.xlsx', req => servicio.plantillaPublica(req.portal, req.query.periodo)));
router.get('/campos', responder(() => ETIQUETAS_CAMPOS));
router.get('/periodo/:periodo', responder(req => require('./convalidacion').consultar(require('../../config/prisma-client'), req.portal, req.params.periodo)));
router.get('/', responder(req => servicio.listar(req.portal, req.query)));
router.post('/', limitarSubida, responder(req => servicio.crear(req.portal, req.body.periodo, req.file, req.body.nombre)));
router.get('/:id', responder(req => servicio.obtener(req.portal, req.params.id)));
router.get('/:id/excel', enviarXlsx('planilla-convalidada-sigep.xlsx', req => servicio.exportarConvalidada(req.portal, req.params.id)));
router.get('/:id/resultados', responder(req => servicio.resultados(req.portal, req.params.id, req.query)));
router.get('/:id/registros/:registroId', responder(req => servicio.registro(req.portal, req.params.id, req.params.registroId)));
router.patch('/:id/registros/:registroId', responder(req => servicio.corregir(req.portal, req.params.id, req.body.version, {
  id: req.params.registroId, datos: req.body.datos, retirar: req.body.retirar === true,
})));
router.get('/:id/subsanacion', enviarXlsx('subsanacion-planilla.xlsx', req => servicio.descargar(req.portal, req.params.id)));
router.post('/:id/subsanacion', limitarSubida, responder(req => servicio.subsanar(req.portal, req.params.id, Number(req.body.version), req.file)));
router.post('/:id/revalidar', responder(req => servicio.validar(req.portal, req.params.id, req.body.version)));

module.exports = router;
