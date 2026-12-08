/**
 * Orquestador de notificaciones de mora. No toca cotizaciones.service.js:
 * lee las empresas en mora de detalle-mora.service y registra todo en NotificacionMora.
 */
const prisma = require('../../../config/prisma-client');
const ApiError = require('../../../utils/api-error');
const detalleMora = require('../detalle-mora.service');
const { CANALES, CANALES_AUTOMATICOS } = require('./canales');
const { construirMensaje, ETAPAS } = require('./plantillas-mora');
const { totalizar } = require('../mora-periodos');

const claveIdempotencia = (empresaId, etapa, canal, corte) => `${empresaId}|${etapa}|${canal}|${corte}`;
const esDuplicado = (error) => error?.code === 'P2002';

function etapasNotificables(fila) {
  if (fila.etapas.includes('PLAN_DE_PAGOS')) return [];
  return [...ETAPAS].reverse().flatMap(etapa => {
    const periodos = fila.detallePeriodos.filter(p => !p.congelado && !p.notificacionRestringida && p.total > 0 &&
      (p.etapa === etapa || etapa === 'NOTA_DE_AVISO' && p.etapa === 'MORA_INICIAL'));
    if (!periodos.length) return [];
    return [{
      ...fila, ultimaAccion: etapa, montoDeuda: totalizar(periodos, 'total'),
      periodosEnMora: detalleMora.formatearPeriodosEnMora(periodos),
      primerVencimientoMora: periodos.map(p => p.vencimiento).sort()[0],
      periodosSeleccionados: periodos,
      desgloseMora: {
        capital: totalizar(periodos, 'capital'),
        actualizacionUfv: totalizar(periodos, 'actualizacionUfv'),
        intereses: totalizar(periodos, 'intereses'),
        multas: totalizar(periodos, 'multas'),
      },
    }];
  });
}

function mensajeDeFila(fila) {
  return construirMensaje({
    etapa: fila.ultimaAccion, nombreEmpresa: fila.nombreEmpresa, numeroPatronal: fila.numeroPatronal,
    periodosEnMora: fila.periodosEnMora, montoDeuda: fila.montoDeuda,
  });
}

/** Mapa de un registro persistido a la forma que consume la UI. */
function mapNotificacion(n) {
  return {
    id: n.id, empresaId: n.empresaId, etapaAccion: n.etapaAccion, canal: n.canal, destinatario: n.destinatario,
    periodosReferencia: n.periodosReferencia, asunto: n.asunto, mensaje: n.mensaje, estado: n.estado, proveedor: n.proveedor,
    errorDetalle: n.errorDetalle ?? null, esAutomatico: n.esAutomatico, usuarioId: n.usuarioId ?? null,
    enviadoEn: new Date(n.enviadoEn).toISOString(),
    whatsappUrl: ETAPAS.includes(n.etapaAccion) ? n.respuestaExterna?.whatsappUrl ?? null : null,
  };
}

async function emitirPdfEtapaSiAplica(fila, usuarioId) {
  if (!['NOTA_DE_AVISO', 'NOTA_DE_CARGO'].includes(fila.ultimaAccion)) return null;
  if (typeof prisma.expedienteDocumental?.upsert !== 'function') return null;
  const convenios = require('../../trazabilidad-documental/convenios');
  const esCargo = fila.ultimaAccion === 'NOTA_DE_CARGO';
  const doc = esCargo
    ? await convenios.notaCargoDesdeMora({ empresaId: fila.empresaId, fila, usuarioId })
    : await convenios.notaAvisoDesdeMora({ empresaId: fila.empresaId, fila, usuarioId });
  if (!doc) return null;
  return {
    doc,
    etiqueta: esCargo ? 'Nota de Cargo' : 'Nota de Aviso',
    uuid: doc.uuid,
    codigo: doc.codigo,
    nombreArchivo: doc.nombre,
    buffer: Buffer.isBuffer(doc.contenido) ? doc.contenido : Buffer.from(doc.contenido),
    urlVerificacion: `/verificar/documento/${doc.uuid}`,
  };
}

/** Envía por un canal y persiste el resultado. Devuelve { resultado, notificacion }. */
async function enviarYRegistrar(fila, canal, { clave, esAutomatico, usuarioId, pdfNotaAviso = null }) {
  if (!ETAPAS.includes(fila.ultimaAccion)) throw new ApiError(409, 'etapa_interna', 'La etapa seleccionada es de uso interno.');
  const adaptador = CANALES[canal];
  const destinatario = adaptador.obtenerDestinatario(fila);
  const { asunto, mensaje: mensajeBase } = mensajeDeFila(fila);
  const urlBase = (process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://localhost:4211').replace(/\/$/, '');
  const etiquetaDoc = pdfNotaAviso?.etiqueta || 'Nota de Aviso';
  const mensaje = canal === 'WHATSAPP' && pdfNotaAviso?.urlVerificacion
    ? `${mensajeBase}\n\n${etiquetaDoc} PDF (verificación): ${urlBase}${pdfNotaAviso.urlVerificacion}`
    : mensajeBase;
  const adjuntos = canal === 'EMAIL' && pdfNotaAviso?.buffer
    ? [{ filename: pdfNotaAviso.nombreArchivo, content: pdfNotaAviso.buffer, contentType: 'application/pdf' }]
    : undefined;
  const envio = await adaptador.enviar({ empresa: fila, payload: { destinatario, asunto, mensaje, adjuntos } });
  const registro = await prisma.notificacionMora.create({
    data: {
      empresaId: fila.empresaId, etapaAccion: fila.ultimaAccion, canal, destinatario, periodosReferencia: fila.periodosEnMora,
      claveIdempotencia: clave, asunto, mensaje, estado: envio.estado, proveedor: envio.proveedor,
      respuestaExterna: envio.respuestaExterna ?? undefined, errorDetalle: envio.errorDetalle ?? null,
      esAutomatico, usuarioId: usuarioId ?? null,
    },
  });
  return mapNotificacion(registro);
}

async function ejecutarNotificacionesAutomaticas({ usuarioId = null, soloSimulacion = false, ahora = new Date() } = {}) {
  const empresas = await detalleMora.actualizarTodas(ahora);
  const resumen = { evaluadas: 0, enviadas: 0, simuladas: 0, omitidasPorDuplicado: 0, fallidas: 0, soloSimulacion, detalles: [] };
  for (const empresa of empresas) {
    const etapas = etapasNotificables(empresa);
    if (etapas.length) resumen.evaluadas += 1;
    for (const fila of etapas) {
    for (const canal of CANALES_AUTOMATICOS) {
      const destinatario = CANALES[canal].obtenerDestinatario(fila);
      const base = { empresaId: fila.empresaId, empresa: fila.nombreEmpresa, etapaAccion: fila.ultimaAccion, canal };
      if (!destinatario) { resumen.detalles.push({ ...base, resultado: 'SIN_CONTACTO' }); continue; }
      const clave = claveIdempotencia(fila.empresaId, fila.ultimaAccion, canal, fila.primerVencimientoMora);
      if (await prisma.notificacionMora.findUnique({ where: { claveIdempotencia: clave } })) {
        resumen.omitidasPorDuplicado += 1; resumen.detalles.push({ ...base, destinatario, resultado: 'OMITIDA_DUPLICADO' }); continue;
      }
      if (soloSimulacion) { resumen.simuladas += 1; resumen.detalles.push({ ...base, destinatario, resultado: 'SIMULADA_SIN_REGISTRO' }); continue; }
      try {
        const pdfNotaAviso = await emitirPdfEtapaSiAplica(fila, usuarioId);
        const n = await enviarYRegistrar(fila, canal, { clave, esAutomatico: true, usuarioId, pdfNotaAviso });
        if (n.estado === 'ENVIADO') resumen.enviadas += 1;
        else if (n.estado === 'SIMULADO') resumen.simuladas += 1;
        else resumen.fallidas += 1;
        resumen.detalles.push({ ...base, destinatario, resultado: n.estado, proveedor: n.proveedor, whatsappUrl: n.whatsappUrl });
      } catch (error) {
        if (esDuplicado(error)) { resumen.omitidasPorDuplicado += 1; resumen.detalles.push({ ...base, destinatario, resultado: 'OMITIDA_DUPLICADO' }); }
        else { resumen.fallidas += 1; resumen.detalles.push({ ...base, destinatario, resultado: 'FALLIDO', error: error.message }); }
      }
    }
    }
  }
  return resumen;
}

async function buscarFila(empresaId, ahora) {
  const id = Number(empresaId);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'empresa_invalida', 'Empresa no válida');
  return detalleMora.consultarEmpresa(id, ahora);
}

async function vistaPreviaEmpresa(empresaId, { ahora = new Date(), etapa } = {}) {
  if (etapa && !ETAPAS.includes(etapa)) throw new ApiError(409, 'etapa_interna', 'La etapa seleccionada es de uso interno.');
  const empresa = await buscarFila(empresaId, ahora);
  const etapas = etapasNotificables(empresa);
  const fila = (etapa ? etapas.find(f => f.ultimaAccion === etapa) : etapas[0]) || empresa;
  const notificable = etapas.includes(fila);
  const canales = Object.entries(CANALES).map(([canal, a]) => {
    const destinatario = a.obtenerDestinatario(fila);
    const proximamente = a.habilitado === false;
    return { canal, destinatario: canal === 'CIUDADANIA_DIGITAL' ? null : destinatario, habilitado: Boolean(destinatario) && !proximamente && notificable, proximamente };
  });
  return { empresaId: fila.empresaId, etapaAccion: fila.ultimaAccion, etapas: etapas.map(f => f.ultimaAccion),
    notificable, canales, ...(notificable ? mensajeDeFila(fila) : { asunto: '', mensaje: '' }) };
}

async function notificarEmpresaManual(empresaId, { canales = [], forzarReenvio = false, etapa, usuarioId = null, ahora = new Date() } = {}) {
  if (etapa && !ETAPAS.includes(etapa)) throw new ApiError(409, 'etapa_interna', 'La etapa seleccionada es de uso interno.');
  const etapas = etapasNotificables(await buscarFila(empresaId, ahora));
  const fila = etapa ? etapas.find(f => f.ultimaAccion === etapa) : etapas[0];
  if (!fila) throw new ApiError(409, 'etapa_no_notificable', 'La empresa no tiene períodos disponibles para notificar.');
  const pedidos = [...new Set(canales)].filter(c => Object.hasOwn(CANALES, c));
  if (!pedidos.length) throw new ApiError(400, 'canales_requeridos', 'Seleccione al menos un canal de notificación.');
  const resultados = [];
  const pdfNotaAviso = await emitirPdfEtapaSiAplica(fila, usuarioId);
  for (const canal of pedidos) {
    const destinatario = CANALES[canal].obtenerDestinatario(fila);
    if (!destinatario) { resultados.push({ canal, resultado: 'SIN_CONTACTO', mensaje: 'La empresa no tiene un contacto válido para este canal.' }); continue; }
    const base = claveIdempotencia(fila.empresaId, fila.ultimaAccion, canal, fila.primerVencimientoMora);
    const existente = await prisma.notificacionMora.findUnique({ where: { claveIdempotencia: base } });
    if (existente && !forzarReenvio) { resultados.push({ canal, resultado: 'OMITIDA_DUPLICADO', notificacion: mapNotificacion(existente) }); continue; }
    const clave = existente ? `${base}|reenvio-${Date.now()}` : base;
    try {
      const n = await enviarYRegistrar(fila, canal, { clave, esAutomatico: false, usuarioId, pdfNotaAviso });
      resultados.push({ canal, resultado: n.estado, notificacion: n, whatsappUrl: n.whatsappUrl });
    } catch (error) {
      if (esDuplicado(error)) resultados.push({ canal, resultado: 'OMITIDA_DUPLICADO' });
      else throw error;
    }
  }
  const demo = resultados.find((r) => r.canal === 'WHATSAPP' && r.whatsappUrl);
  return {
    empresaId: fila.empresaId,
    etapaAccion: fila.ultimaAccion,
    resultados,
    whatsappUrl: demo?.whatsappUrl ?? null,
    documentoNotaAviso: pdfNotaAviso ? {
      uuid: pdfNotaAviso.uuid,
      codigo: pdfNotaAviso.codigo,
      nombreArchivo: pdfNotaAviso.nombreArchivo,
      urlVerificacion: pdfNotaAviso.urlVerificacion,
    } : null,
  };
}

async function generarPdfEtapaEmpresa(empresaId, etapa = 'NOTA_DE_AVISO', { usuarioId = null, ahora = new Date() } = {}) {
  if (!['NOTA_DE_AVISO', 'NOTA_DE_CARGO'].includes(etapa)) {
    throw new ApiError(400, 'etapa_invalida', 'Solo se puede generar PDF para Nota de Aviso o Nota de Cargo.');
  }
  const etapas = etapasNotificables(await buscarFila(empresaId, ahora));
  const fila = etapas.find(f => f.ultimaAccion === etapa);
  if (!fila) {
    throw new ApiError(409, 'etapa_no_notificable', `La empresa no tiene períodos disponibles para ${etapa === 'NOTA_DE_CARGO' ? 'Nota de Cargo' : 'Nota de Aviso'}.`);
  }
  const emitido = await emitirPdfEtapaSiAplica(fila, usuarioId);
  if (!emitido?.doc) throw new ApiError(500, 'pdf_no_disponible', 'No se pudo generar el PDF solicitado.');
  return emitido.doc;
}

async function generarPdfNotaAvisoEmpresa(empresaId, opciones = {}) {
  return generarPdfEtapaEmpresa(empresaId, 'NOTA_DE_AVISO', opciones);
}

async function listarHistorialNotificaciones(empresaId) {
  const id = Number(empresaId);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'empresa_invalida', 'Empresa no válida');
  const lista = await prisma.notificacionMora.findMany({ where: { empresaId: id }, orderBy: { enviadoEn: 'desc' } });
  return lista.map(mapNotificacion);
}

module.exports = {
  ejecutarNotificacionesAutomaticas, notificarEmpresaManual, listarHistorialNotificaciones, vistaPreviaEmpresa, claveIdempotencia, generarPdfNotaAvisoEmpresa, generarPdfEtapaEmpresa,
};
