const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const dicomUtil = require('./dicom-util');
const { parseArchivoDicom, LectorDicomError } = require('./dicom-parser');
const { extraerBoundary, parsearMultipart, construirMultipartUnaParte } = require('./dicom-multipart');

const CONFIGURACION_ID = 1;

// Raíz de almacenamiento de archivos DICOM reales recibidos por STOW-RS.
// Ruta relativa guardada en InstanciaDicom.rutaArchivo; esta constante es la
// única que conoce la ruta absoluta en disco.
const RAIZ_UPLOADS_DICOM = path.join(__dirname, '..', '..', '..', 'uploads', 'dicom');

// ── QIDO-RS (ya existente) ───────────────────────────────────────────

/** Devuelve estudios en formato QIDO-RS (DICOMweb): JSON tag/VR, no envuelto en {data}. */
async function listarEstudiosPorPaciente(patientId) {
  const registros = await prisma.estudioDicom.findMany({ where: { patientId }, orderBy: { id: 'desc' } });
  return registros.map(mapQido);
}

function formatearFechaDicom(fecha) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}${pad(fecha.getMonth() + 1)}${pad(fecha.getDate())}`;
}

function mapQido(e) {
  return {
    '0020000D': { vr: 'UI', Value: [e.studyInstanceUid] },   // StudyInstanceUID
    '00080050': { vr: 'SH', Value: [e.accessionNumber] },    // AccessionNumber
    '00080060': { vr: 'CS', Value: [e.modality] },           // Modality
    '00100020': { vr: 'LO', Value: [e.patientId] },          // PatientID
    '00080020': { vr: 'DA', Value: [formatearFechaDicom(e.studyDate)] }, // StudyDate
    '00081030': { vr: 'LO', Value: [e.studyDescription] },   // StudyDescription
  };
}

// ── STOW-RS (recepción real de archivos DICOM) ──────────────────────

/** Convierte "YYYYMMDD" (DA) a Date; si falta o es inválido, usa la fecha actual. */
function parsearFechaDicom(da) {
  if (da && /^\d{8}$/.test(da)) {
    const anio = Number(da.slice(0, 4));
    const mes = Number(da.slice(4, 6)) - 1;
    const dia = Number(da.slice(6, 8));
    const fecha = new Date(Date.UTC(anio, mes, dia));
    if (!Number.isNaN(fecha.getTime())) return fecha;
  }
  return new Date();
}

async function generarAccessionNumberUnico() {
  const total = await prisma.estudioDicom.count();
  return dicomUtil.generarAccessionNumber(total + 1);
}

/**
 * Busca (o crea) el EstudioDicom padre de un studyInstanceUid recibido por
 * STOW-RS. Si ya existe (reenvío de instancias de un estudio ya conocido),
 * lo reutiliza. Si no, intenta enlazarlo a una SolicitudImagen existente por
 * CI + estado programada; si no hay coincidencia, lo crea como estudio
 * "no enlazado" (solicitudImagenId: null) — simplificación aceptada: no hay
 * UI de reconciliación posterior en esta ronda.
 */
async function encontrarOCrearEstudio(tags) {
  const existente = await prisma.estudioDicom.findUnique({ where: { studyInstanceUid: tags.studyInstanceUid } });
  if (existente) return existente;

  let solicitudImagenId = null;
  if (tags.patientId) {
    const solicitud = await prisma.solicitudImagen.findFirst({
      where: { ci: tags.patientId, estado: 'programada' },
      orderBy: { id: 'desc' },
    });
    if (solicitud) solicitudImagenId = solicitud.id;
  }

  const accessionNumber = tags.accessionNumber || await generarAccessionNumberUnico();

  return prisma.estudioDicom.create({
    data: {
      solicitudImagenId,
      studyInstanceUid: tags.studyInstanceUid,
      accessionNumber,
      modality: tags.modality || 'OT',
      patientId: tags.patientId || '',
      studyDate: parsearFechaDicom(tags.studyDate),
      studyDescription: tags.studyDescription || '',
    },
  });
}

function rutaArchivoInstancia(studyInstanceUid, sopInstanceUid) {
  return path.join(studyInstanceUid, `${sopInstanceUid}.dcm`);
}

/** Guarda los bytes en disco y crea (o, si ya existe, reutiliza) la fila InstanciaDicom. */
async function guardarInstancia(estudio, tags, bytes) {
  const existente = await prisma.instanciaDicom.findUnique({ where: { sopInstanceUid: tags.sopInstanceUid } });
  if (existente) {
    // Idempotencia STOW-RS: reenviar la misma instancia no es un error.
    return { instancia: existente, creada: false };
  }

  const rutaRelativa = rutaArchivoInstancia(tags.studyInstanceUid, tags.sopInstanceUid);
  const rutaAbsoluta = path.join(RAIZ_UPLOADS_DICOM, rutaRelativa);
  fs.mkdirSync(path.dirname(rutaAbsoluta), { recursive: true });
  fs.writeFileSync(rutaAbsoluta, bytes);

  const instancia = await prisma.instanciaDicom.create({
    data: {
      estudioDicomId: estudio.id,
      seriesInstanceUid: tags.seriesInstanceUid || '',
      sopInstanceUid: tags.sopInstanceUid,
      rutaArchivo: rutaRelativa,
      tamanioBytes: bytes.length,
    },
  });
  return { instancia, creada: true };
}

function construirUrlRetrieve(req, studyUid, seriesUid, sopUid) {
  const base = `${req.protocol}://${req.get('host')}/dicomweb`;
  return `${base}/studies/${studyUid}/series/${seriesUid}/instances/${sopUid}`;
}

/**
 * Procesa una solicitud STOW-RS completa: valida que DICOM esté habilitado,
 * separa el multipart/related en instancias individuales, y por cada una
 * intenta parsear + almacenar. Soporta éxito parcial (algunas instancias
 * pueden fallar sin abortar toda la solicitud).
 */
async function recibirStow(req) {
  const config = await prisma.configuracionInteroperabilidad.findUnique({ where: { id: CONFIGURACION_ID } });
  if (!config?.dicomHabilitado) {
    throw new ApiError(409, 'dicom_deshabilitado', 'La recepción DICOM (STOW-RS) no está habilitada en la configuración de interoperabilidad');
  }

  const contentType = req.headers['content-type'] || '';
  const boundary = extraerBoundary(contentType);
  if (!boundary || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new ApiError(400, 'solicitud_invalida', 'Se esperaba un body multipart/related con boundary y al menos una parte DICOM');
  }

  const partes = parsearMultipart(req.body, boundary);
  if (partes.length === 0) {
    throw new ApiError(400, 'solicitud_invalida', 'No se encontró ninguna parte dentro del multipart/related recibido');
  }

  const exitosas = [];
  const fallidas = [];

  for (const parte of partes) {
    try {
      const tags = parseArchivoDicom(parte.body);
      if (!tags.studyInstanceUid || !tags.sopInstanceUid) {
        const razon = 'Faltan StudyInstanceUID o SOPInstanceUID en el archivo';
        fallidas.push({ sopInstanceUid: tags.sopInstanceUid || null, razon });
        await registrarEvento({ studyInstanceUid: tags.studyInstanceUid, sopInstanceUid: tags.sopInstanceUid, estado: 'rechazado', motivo: razon });
        continue;
      }
      const estudio = await encontrarOCrearEstudio(tags);
      const { instancia } = await guardarInstancia(estudio, tags, parte.body);
      exitosas.push({
        studyInstanceUid: estudio.studyInstanceUid,
        seriesInstanceUid: instancia.seriesInstanceUid,
        sopInstanceUid: instancia.sopInstanceUid,
      });
      await registrarEvento({
        studyInstanceUid: estudio.studyInstanceUid,
        sopInstanceUid: instancia.sopInstanceUid,
        estado: 'recibido',
        emparejado: estudio.solicitudImagenId != null,
      });
    } catch (err) {
      const razon = err instanceof LectorDicomError ? err.message : `Error inesperado: ${err.message}`;
      fallidas.push({ sopInstanceUid: null, razon });
      await registrarEvento({ studyInstanceUid: null, sopInstanceUid: null, estado: 'rechazado', motivo: razon });
    }
  }

  const respuesta = construirRespuestaStow(req, exitosas, fallidas);
  const status = fallidas.length === 0 ? 200 : (exitosas.length > 0 ? 202 : 400);
  return { status, body: respuesta };
}

function construirRespuestaStow(req, exitosas, fallidas) {
  const cuerpo = {};
  if (exitosas.length > 0) {
    const primeraUrl = construirUrlRetrieve(req, exitosas[0].studyInstanceUid, exitosas[0].seriesInstanceUid, exitosas[0].sopInstanceUid);
    cuerpo['00081190'] = { vr: 'UR', Value: [primeraUrl] };
    cuerpo['00081199'] = {
      vr: 'SQ',
      Value: exitosas.map((e) => ({
        '00081155': { vr: 'UI', Value: [e.sopInstanceUid] }, // ReferencedSOPInstanceUID
        '00081190': { vr: 'UR', Value: [construirUrlRetrieve(req, e.studyInstanceUid, e.seriesInstanceUid, e.sopInstanceUid)] },
      })),
    };
  }
  if (fallidas.length > 0) {
    cuerpo['00081198'] = {
      vr: 'SQ',
      Value: fallidas.map((f) => ({
        ...(f.sopInstanceUid ? { '00081155': { vr: 'UI', Value: [f.sopInstanceUid] } } : {}),
        '00081197': { vr: 'US', Value: [0x0110] }, // FailureReason genérico (procesamiento fallido)
        '00080100': { vr: 'CS', Value: [f.razon] }, // reutilizado de forma no estándar para llevar el mensaje legible
      })),
    };
  }
  return cuerpo;
}

// ── WADO-RS (recuperación de bytes reales) ───────────────────────────

async function recuperarInstancia(studyUid, seriesUid, sopUid) {
  const instancia = await prisma.instanciaDicom.findUnique({ where: { sopInstanceUid: sopUid }, include: { estudio: true } });
  if (!instancia || instancia.estudio.studyInstanceUid !== studyUid || instancia.seriesInstanceUid !== seriesUid) {
    throw new ApiError(404, 'instancia_no_encontrada', 'No existe la instancia DICOM solicitada');
  }
  const rutaAbsoluta = path.join(RAIZ_UPLOADS_DICOM, instancia.rutaArchivo);
  if (!fs.existsSync(rutaAbsoluta)) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo DICOM de esta instancia ya no está disponible en disco');
  }
  return fs.readFileSync(rutaAbsoluta);
}

function empaquetarWado(bytes) {
  const boundary = `wado-${crypto.randomBytes(16).toString('hex')}`;
  const body = construirMultipartUnaParte(bytes, boundary);
  return { boundary, body };
}

// ── Bitácora STOW-RS ─────────────────────────────────────────────────
// Antes un archivo rechazado (corrupto/mal formado) no dejaba rastro alguno:
// solo se devolvía en la respuesta HTTP del momento y se perdía para siempre.

async function registrarEvento({ studyInstanceUid, sopInstanceUid, estado, motivo, emparejado }) {
  await prisma.eventoDicom.create({
    data: { studyInstanceUid: studyInstanceUid ?? null, sopInstanceUid: sopInstanceUid ?? null, estado, motivo: motivo ?? null, emparejado: !!emparejado },
  });
}

async function listarEventos() {
  const registros = await prisma.eventoDicom.findMany({ orderBy: { id: 'desc' }, take: 200 });
  return registros.map(mapEvento);
}

function mapEvento(e) {
  return {
    evd_id: e.id,
    evd_study_instance_uid: e.studyInstanceUid,
    evd_sop_instance_uid: e.sopInstanceUid,
    evd_estado: e.estado,
    evd_emparejado: e.emparejado,
    evd_motivo: e.motivo,
    evd_creado_en: e.creadoEn.toISOString(),
  };
}

module.exports = {
  listarEstudiosPorPaciente,
  recibirStow,
  recuperarInstancia,
  empaquetarWado,
  listarEventos,
};
