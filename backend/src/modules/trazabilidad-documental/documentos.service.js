const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { createHash, randomUUID } = require('node:crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { identificarPdf } = require('./documentos-pdf');

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const uuidValido = uuid => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid);
const fechaBolivia = fecha => new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/La_Paz' }).format(fecha);
const codigo = (prefijo, fecha, uuid) => prefijo + '-' + fechaBolivia(fecha) + '-' + uuid.replaceAll('-', '').slice(0, 16).toUpperCase();
const privado = { select: {
  uuid: true, codigo: true, tipo: true, titulo: true, version: true, emitidoEn: true,
  estado: true, emisor: true, expediente: { select: { codigo: true } },
} };
const tiposPortal = ['PLANILLA_SUELDOS', 'LIQUIDACION_MORA', 'COT_01', 'PAQUETE_TRAMITE'];
const noEncontrado = () => new ApiError(404, 'documento_no_encontrado', 'Documento no encontrado.');

async function bloquearOrigen(tx, origen, referencia) {
  const clave = JSON.stringify([origen, referencia]);
  await sqlCotizaciones(tx)`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))::text`;
}

async function cambiarEstado(tx, documento, estadoNuevo, motivo, usuarioId) {
  if (documento.estado === estadoNuevo) return;
  await tx.documentoEmitido.update({ where: { id: documento.id }, data: { estado: estadoNuevo } });
  await tx.movimientoDocumentoEmitido.create({ data: {
    documentoId: documento.id, usuarioId, estadoPrevio: documento.estado, estadoNuevo, motivo,
  } });
}

async function sustituirDocumentosPortal(tx, planillaId, motivo = 'Rectificación del trámite del Portal.') {
  const origen = 'PLANILLA_SALARIOS';
  const referencia = String(planillaId);
  await bloquearOrigen(tx, origen, referencia);
  const vigentes = await tx.documentoEmitido.findMany({
    where: { expediente: { origen, referencia }, estado: 'VIGENTE', tipo: { in: tiposPortal } },
    select: { id: true, estado: true },
  });
  for (const documento of vigentes) await cambiarEstado(tx, documento, 'SUSTITUIDO', motivo);
}

function urlPublica(uuid) {
  let url;
  try {
    const corsBase = process.env.NODE_ENV !== 'production' && String(process.env.CORS_ORIGIN || '').split(',')[0].trim();
    const base = process.env.DOCUMENTOS_URL_PUBLICA || corsBase;
    url = new URL(base);
  } catch {
    throw new ApiError(503, 'verificacion_sin_configurar', 'Configure la URL pública de verificación documental.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local && process.env.NODE_ENV !== 'production')) ||
    url.username || url.password || url.search || url.hash || url.href.length > 180) {
    throw new ApiError(503, 'verificacion_sin_configurar', 'Revise la URL pública de verificación documental.');
  }
  return new URL(url.pathname.replace(/\/$/, '') + '/verificar/documento/' + uuid, url).href;
}

function revisionDe(datos) {
  return sha256(JSON.stringify(datos, (_clave, valor) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return valor;
    return Object.fromEntries(Object.keys(valor).sort().map(clave => [clave, valor[clave]]));
  }));
}

function revisionDocumental(revision, versionPlantilla = '1') {
  return revisionDe({ revision, versionPlantilla, versionMotor: '1' });
}

// El generador recibe datos canónicos del dominio en el servidor. Nunca archivos
// del cliente. El llamador autentica y autoriza el recurso antes de emitir.
async function emitir({ origen, referencia, empresaId = null, gestion, periodo, tipo, titulo, revision,
  usuarioId, nombre, renderizar, fecha = new Date(), historico = false, vigente, versionPlantilla = '1' }, tx) {
  if (!tx) return prisma.$transaction(cliente => emitir({
    origen, referencia, empresaId, gestion, periodo, tipo, titulo, revision, usuarioId, nombre, renderizar, fecha, historico, vigente, versionPlantilla,
  }, cliente), { timeout: 60000, maxWait: 10000 });
  if (![origen, referencia, tipo, titulo, revision, nombre].every(v => typeof v === 'string' && v.length) ||
    typeof renderizar !== 'function') throw new Error('La emisión documental requiere una fuente, una revisión y una plantilla.');

  await bloquearOrigen(tx, origen, referencia);
  const uuidExp = randomUUID();
  const expediente = await tx.expedienteDocumental.upsert({
    where: { origen_referencia: { origen, referencia } },
    update: {},
    create: { uuid: uuidExp, codigo: codigo('EXP', fecha, uuidExp), origen, referencia, empresaId, gestion, periodo },
  });
  if (expediente.empresaId !== empresaId) throw new Error('El expediente documental pertenece a otra empresa.');
  const familia = { expedienteId: expediente.id, tipo };
  const revisionOrigen = revisionDocumental(revision, versionPlantilla);
  const previo = await tx.documentoEmitido.findUnique({
    where: { expedienteId_tipo_revisionOrigen: { ...familia, revisionOrigen } },
  });
  if (previo) return previo;
  const anterior = await tx.documentoEmitido.findFirst({
    where: familia, orderBy: { version: 'desc' }, select: { id: true, version: true, estado: true },
  });
  if (historico || (vigente && !(await vigente(tx)))) {
    throw new ApiError(404, 'documento_historico_sin_original', 'El archivo original de esta versión histórica no figura en el registro.');
  }

  const uuid = randomUUID();
  const version = (anterior?.version ?? 0) + 1;
  const codigoDoc = codigo('DOC', fecha, uuid);
  const url = urlPublica(uuid);
  const original = await renderizar();
  const contenido = await identificarPdf(original, { url, uuid, codigo: codigoDoc, expediente: expediente.codigo, version, fecha });
  if (anterior?.estado === 'VIGENTE') {
    await cambiarEstado(tx, anterior, 'SUSTITUIDO', 'Emisión de una versión posterior.', usuarioId);
  }
  return tx.documentoEmitido.create({ data: {
    ...familia, uuid, codigo: codigoDoc, titulo, revisionOrigen, version, anteriorId: anterior?.id,
    contenido, sha256: sha256(contenido), nombre, usuarioId, emitidoEn: fecha,
    emisor: usuarioId ? 'INTEGRA' : empresaId ? 'PORTAL_EMPLEADOR' : 'SISTEMA',
  } });
}

async function verificar(uuid) {
  if (!uuidValido(uuid)) return null;
  const doc = await prisma.documentoEmitido.findUnique({ where: { uuid }, select: {
    uuid: true, codigo: true, titulo: true, version: true, emitidoEn: true, estado: true, sha256: true,
    expediente: { select: { codigo: true } },
  } });
  return doc && { ...doc, institucion: 'Caja de Salud de Caminos y R.A.' };
}

async function listar(where, mostrarUsuario = false) {
  const select = mostrarUsuario ? { ...privado.select, usuario: { select: { nombre: true, apellido: true } } } : privado.select;
  return prisma.documentoEmitido.findMany({ where, select, orderBy: [{ tipo: 'asc' }, { version: 'desc' }] });
}

async function consultar(uuid, alcance, archivo = false, mostrarUsuario = false) {
  if (!uuidValido(uuid)) throw noEncontrado();
  const where = { uuid, AND: [alcance] };
  if (archivo) {
    const documento = await prisma.documentoEmitido.findFirst({ where });
    if (!documento) throw noEncontrado();
    return documento;
  }
  const documento = await prisma.documentoEmitido.findUnique({
    where, select: { expediente: true },
  });
  if (!documento) throw noEncontrado();
  return listar({ expedienteId: documento.expediente.id, AND: [alcance] }, mostrarUsuario);
}

async function anular(uuid, motivo, usuarioId) {
  if (!uuidValido(uuid)) throw noEncontrado();
  return prisma.$transaction(async tx => {
    const previo = await tx.documentoEmitido.findUnique({ where: { uuid }, select: { expediente: true } });
    if (!previo) throw noEncontrado();
    await bloquearOrigen(tx, previo.expediente.origen, previo.expediente.referencia);
    const documento = await tx.documentoEmitido.findUniqueOrThrow({ where: { uuid }, select: { id: true, estado: true } });
    await cambiarEstado(tx, documento, 'ANULADO', motivo, usuarioId);
    return { uuid, estado: 'ANULADO' };
  });
}

function enviar(res, documento, disposicion = 'inline') {
  if (!uuidValido(documento.uuid) || sha256(documento.contenido) !== documento.sha256) {
    throw new ApiError(409, 'documento_alterado', 'El archivo almacenado no coincide con el registro documental.');
  }
  require('./control-emision').autorizarPdf(res, 'OFICIAL');
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Documento-UUID': documento.uuid,
    'Content-Disposition': disposicion + "; filename*=UTF-8''" + encodeURIComponent(documento.nombre),
  });
  res.type('application/pdf').send(documento.contenido);
}

module.exports = { emitir, verificar, consultar, listar, enviar, revisionDe, revisionDocumental, sha256, anular, sustituirDocumentosPortal };
