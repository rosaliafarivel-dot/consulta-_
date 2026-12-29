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
    console.error('[validacion-planillas]', err.code ?? err.name, err.message);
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

// Flujo reestructurado en fases con maqueta oficial de 6 columnas (A–F)
const maqueta = require('./maqueta-oficial');
router.get('/maqueta/plantilla', enviarXlsx('Plantilla_Validacion_Planillas_INTEGRA.xlsx', async req => {
  const db = require('../../config/prisma-client');
  const empresa = await db.empresa.findUnique({
    where: { id: req.portal.empresaId },
    select: { razonSocial: true, numeroPatronal: true, nit: true, regionalPatronal: true },
  });
  return maqueta.generarPlantillaMaqueta(empresa, req.query?.periodo);
}));
router.post('/maqueta/validar', limitarSubida, responder(async req => {
  if (!req.file) throw new ApiError(422, 'archivo_requerido', 'Seleccione un archivo Excel (.xlsx) antes de validar.');
  const db = require('../../config/prisma-client');
  return maqueta.validarArchivoEnFases(db, req.portal.empresaId, req.file.buffer, req.file.originalname);
}));
router.post('/maqueta/observaciones-excel', enviarXlsx('Observaciones_Validacion_Planilla.xlsx', async req => {
  const db = require('../../config/prisma-client');
  const empresa = await db.empresa.findUnique({
    where: { id: req.portal.empresaId },
    select: { razonSocial: true, numeroPatronal: true, nit: true },
  });
  return maqueta.generarExcelObservaciones({
    empresa,
    nombreArchivo: req.body?.nombreArchivo || 'planilla.xlsx',
    fase: req.body?.fase || 'FASE_A',
    resumen: req.body?.resumen || { total: 0, validos: 0, conObservacion: 0 },
    observaciones: Array.isArray(req.body?.observaciones) ? req.body.observaciones : [],
  });
}));
router.post('/maqueta/confirmar', limitarSubida, responder(async req => {
  if (!req.file) throw new ApiError(422, 'archivo_requerido', 'Adjunte la planilla validada para confirmar la convalidación.');
  const { createHash } = require('node:crypto');
  const db = require('../../config/prisma-client');
  const { conciliar } = require('./conciliacion');
  const { consultarPadron, limitesPeriodo } = require('./afiliaciones');

  const periodoRaw = String(req.body?.periodo || '').trim();
  const periodo = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodoRaw)
    ? periodoRaw
    : new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).format(new Date());
  limitesPeriodo(periodo);

  const resultado = await maqueta.validarArchivoEnFases(db, req.portal.empresaId, req.file.buffer, req.file.originalname);
  if (!resultado.aprobado || resultado.resumen.conObservacion > 0 || !resultado.registros.length || resultado.registros.some(r => !r.valido)) {
    throw new ApiError(422, 'planilla_con_observaciones', 'No se puede convalidar una planilla con observaciones. Corrija los errores y vuelva a subirla.', resultado);
  }

  const redondear2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  const totales = resultado.registros.reduce((acc, r) => ({
    totalTrabajadores: acc.totalTrabajadores + 1,
    totalHaberBasico: redondear2(acc.totalHaberBasico + Number(r.haberBasico || 0)),
    totalBonoAntiguedad: redondear2(acc.totalBonoAntiguedad + Number(r.bonoAntiguedad || 0)),
    totalOtrosIngresos: redondear2(acc.totalOtrosIngresos + Number(r.otrosIngresos || 0)),
    totalGanadoGlobal: redondear2(acc.totalGanadoGlobal + Number(r.totalIngresos || 0)),
    totalRcIva: redondear2(acc.totalRcIva + Number(r.rcIva || 0)),
    totalAfp: redondear2(acc.totalAfp + Number(r.afp || 0)),
    totalOtrosDescuentos: redondear2(acc.totalOtrosDescuentos + Number(r.otrosDescuentos || 0)),
    totalDescuentos: redondear2(acc.totalDescuentos + Number(r.totalDescuentos || 0)),
    totalLiquidoPagable: redondear2(acc.totalLiquidoPagable + Number(r.liquidoPagable || 0)),
  }), {
    totalTrabajadores: 0,
    totalHaberBasico: 0,
    totalBonoAntiguedad: 0,
    totalOtrosIngresos: 0,
    totalGanadoGlobal: 0,
    totalRcIva: 0,
    totalAfp: 0,
    totalOtrosDescuentos: 0,
    totalDescuentos: 0,
    totalLiquidoPagable: 0,
  });

  // Persistir en portal_planilla_validacion con formato SIGEP para que Nueva declaración la use automáticamente
  const filas = resultado.registros.map(r => ({
    id: `fila-${r.filaExcel}`,
    hoja: resultado.nombreHoja || maqueta.HOJA_SIGEP,
    fila: r.filaExcel,
    retirada: false,
    omitida: false,
    subsanada: false,
    invalidas: [],
    celdas: {},
    datos: {
      formato: 'SIGEP',
      tipoDocumento: 'CI',
      numeroDocumento: r.carnetInfo.base,
      complemento: r.carnetInfo.complemento || '',
      documentoOriginal: r.carnet,
      nombreCompleto: r.nombreCompleto,
      nac: r.nac || 'BO',
      fechaNacimiento: r.fechaNacimientoDmy || r.fechaNacimiento || '',
      itemBaja: r.itemBaja || '',
      diasPagados: r.diasTrab,
      cuentaBancariaEnmascarada: r.cuentaBancaria
        ? '*'.repeat(Math.max(0, r.cuentaBancaria.length - 4)) + r.cuentaBancaria.slice(-4)
        : '',
      cargo: r.puesto,
      haberBasico: r.haberBasico,
      bonoAntiguedad: r.bonoAntiguedad,
      otrosIngresos: r.otrosIngresos,
      otrosBonos: r.otrosIngresos,
      totalIngresos: r.totalIngresos,
      rcIva: r.rcIva,
      afp: r.afp,
      otrosDescuentos: r.otrosDescuentos,
      totalDescuentos: r.totalDescuentos,
      liquidoPagable: r.liquidoPagable,
    },
  }));

  const metadatos = {
    formato: 'SIGEP',
    origen: 'MAQUETA_OFICIAL_FASES',
    origenEtiqueta: 'Planilla SIGEP',
    periodo,
    nombreArchivo: req.file.originalname,
    totales,
  };
  const padron = await consultarPadron(db, req.portal, periodo);
  const conciliacion = conciliar(filas, padron, metadatos);
  const hashArchivo = createHash('sha256').update(req.file.buffer).digest('hex');

  const resultadoGuardado = {
    estado: 'VALIDADA',
    origen: 'Planilla SIGEP',
    totales,
    resumen: {
      declaradas: resultado.resumen.total,
      validadas: resultado.resumen.validos,
      incorrectas: 0,
      omitidas: 0,
      duplicadas: 0,
      observaciones: 0,
      subsanadas: 0,
      avance: 100,
    },
    pendientes: [],
    conciliacionPadron: conciliacion.estado,
  };

  const borrador = await db.portalPlanillaValidacion.upsert({
    where: {
      empresaId_numeroPatronal_periodo_hashArchivo: {
        empresaId: req.portal.empresaId,
        numeroPatronal: req.portal.numeroPatronal,
        periodo,
        hashArchivo,
      },
    },
    create: {
      empresaId: req.portal.empresaId,
      numeroPatronal: req.portal.numeroPatronal,
      periodo,
      nombreArchivo: req.file.originalname,
      tamanoArchivo: req.file.size,
      hashArchivo,
      archivoOriginal: req.file.buffer,
      formato: 'SIGEP',
      metadatos,
      filas,
      resultado: resultadoGuardado,
      estado: 'VALIDADA',
      version: 1,
    },
    update: {
      nombreArchivo: req.file.originalname,
      tamanoArchivo: req.file.size,
      archivoOriginal: req.file.buffer,
      formato: 'SIGEP',
      metadatos,
      filas,
      resultado: resultadoGuardado,
      estado: 'VALIDADA',
      version: { increment: 1 },
    },
  });

  await db.portalPlanillaValidacionEvento.create({
    data: {
      borradorId: borrador.id,
      actor: `empleador-${req.portal.empresaId}`,
      accion: 'CONVALIDACION_MAQUETA_SIGEP',
      version: borrador.version,
      detalle: { periodo, total: resultado.resumen.total, totales, estado: 'VALIDADA' },
    },
  });

  return {
    id: borrador.id,
    periodo,
    convalidada: true,
    origen: 'Planilla SIGEP',
    codigoConstancia: maqueta.generarCodigoConstancia(req.portal.empresaId, resultado.registros),
    fechaConvalidacion: borrador.actualizadoEn.toISOString(),
    nombreArchivo: req.file.originalname,
    resumen: resultado.resumen,
    totales,
    registros: resultado.registros,
  };
}));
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
