const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const builder = require('./hl7-builder');
const { enviarMensajeMllp } = require('./mllp-client');

const CONFIGURACION_ID = 1;

async function listarMensajes() {
  const registros = await prisma.hL7Mensaje.findMany({ orderBy: { id: 'desc' }, take: 200 });
  return registros.map(mapMensaje);
}

function mapMensaje(m) {
  return {
    hl7_id: m.id,
    hl7_tipo: m.tipo,
    hl7_entidad_tipo: m.entidadTipo,
    hl7_entidad_id: m.entidadId,
    hl7_contenido: m.contenido,
    hl7_estado: m.estado,
    hl7_intentos: m.intentos,
    hl7_ultimo_error: m.ultimoError,
    hl7_enviado_en: m.enviadoEn ? m.enviadoEn.toISOString() : null,
    hl7_creado_en: m.creadoEn.toISOString(),
  };
}

/** Configuración única del transporte MLLP saliente — se crea perezosamente si no existe todavía. */
async function obtenerConfiguracion() {
  const existente = await prisma.configuracionInteroperabilidad.findUnique({ where: { id: CONFIGURACION_ID } });
  const config = existente ?? await prisma.configuracionInteroperabilidad.create({ data: { id: CONFIGURACION_ID } });
  return mapConfiguracion(config);
}

async function actualizarConfiguracion({ hl7Habilitado, hl7Host, hl7Puerto, hl7TimeoutMs, dicomHabilitado, dicomAeTitleLocal }, usuarioId) {
  if (hl7Habilitado && (!hl7Host || !hl7Puerto)) {
    throw new ApiError(400, 'configuracion_incompleta', 'Para habilitar el envío HL7 se requiere host y puerto del receptor');
  }
  const actual = await obtenerConfiguracionCruda(); // asegura que la fila exista antes del upsert
  const actualizada = await prisma.configuracionInteroperabilidad.update({
    where: { id: CONFIGURACION_ID },
    data: {
      hl7Habilitado: !!hl7Habilitado,
      hl7Host: hl7Host ?? null,
      hl7Puerto: hl7Puerto ? Number(hl7Puerto) : null,
      hl7TimeoutMs: hl7TimeoutMs ? Number(hl7TimeoutMs) : 5000,
      dicomHabilitado: dicomHabilitado !== undefined ? !!dicomHabilitado : actual.dicomHabilitado,
      dicomAeTitleLocal: dicomAeTitleLocal !== undefined ? (dicomAeTitleLocal || null) : actual.dicomAeTitleLocal,
      actualizadoPor: usuarioId ?? null,
    },
  });
  return mapConfiguracion(actualizada);
}

/**
 * NOTA: ConfiguracionInteroperabilidad es una fila única compartida por HL7
 * y DICOM (STOW-RS, ver dicom/dicom.service.js) pese a vivir históricamente
 * en el módulo hl7 — no existe una tabla de config paralela para DICOM.
 */
function mapConfiguracion(c) {
  return {
    cfi_hl7_habilitado: c.hl7Habilitado,
    cfi_hl7_host: c.hl7Host,
    cfi_hl7_puerto: c.hl7Puerto,
    cfi_hl7_timeout_ms: c.hl7TimeoutMs,
    cfi_dicom_habilitado: c.dicomHabilitado,
    cfi_dicom_ae_title_local: c.dicomAeTitleLocal,
    cfi_actualizado_en: c.actualizadoEn.toISOString(),
  };
}

async function obtenerConfiguracionCruda() {
  const existente = await prisma.configuracionInteroperabilidad.findUnique({ where: { id: CONFIGURACION_ID } });
  return existente ?? prisma.configuracionInteroperabilidad.create({ data: { id: CONFIGURACION_ID } });
}

/**
 * Registra el mensaje en la bitácora y, si el transporte MLLP está habilitado,
 * intenta enviarlo de verdad por la red — antes esto solo escribía en la tabla
 * y nunca salía del sistema.
 */
async function registrarMensaje(tipo, entidadTipo, entidadId, contenido) {
  const creado = await prisma.hL7Mensaje.create({ data: { tipo, entidadTipo, entidadId, contenido } });
  const config = await prisma.configuracionInteroperabilidad.findUnique({ where: { id: CONFIGURACION_ID } });
  if (!config?.hl7Habilitado) return;
  await intentarEnvio(creado.id, contenido, config);
}

async function intentarEnvio(mensajeId, contenido, config) {
  try {
    await enviarMensajeMllp(contenido, { host: config.hl7Host, puerto: config.hl7Puerto, timeoutMs: config.hl7TimeoutMs });
    await prisma.hL7Mensaje.update({
      where: { id: mensajeId },
      data: { estado: 'enviado', enviadoEn: new Date(), intentos: { increment: 1 }, ultimoError: null },
    });
  } catch (err) {
    await prisma.hL7Mensaje.update({
      where: { id: mensajeId },
      data: { estado: 'fallido', intentos: { increment: 1 }, ultimoError: err.message },
    });
  }
}

/** Reintento manual de un mensaje fallido (no hay reintento automático programado). */
async function reenviarMensaje(id) {
  const mensaje = await prisma.hL7Mensaje.findUnique({ where: { id: Number(id) } });
  if (!mensaje) {
    throw new ApiError(404, 'mensaje_no_encontrado', 'El mensaje HL7 no existe');
  }
  const config = await prisma.configuracionInteroperabilidad.findUnique({ where: { id: CONFIGURACION_ID } });
  if (!config?.hl7Habilitado) {
    throw new ApiError(409, 'transporte_deshabilitado', 'El envío HL7 no está habilitado en la configuración de interoperabilidad');
  }
  await intentarEnvio(mensaje.id, mensaje.contenido, config);
  const actualizado = await prisma.hL7Mensaje.findUnique({ where: { id: mensaje.id } });
  return mapMensaje(actualizado);
}

// ── Generadores por evento de dominio ────────────────────────────────
// Llamados fire-and-forget desde los servicios de dominio ya existentes;
// cada uno atrapa sus propios errores para no romper el flujo principal
// si la generación del mensaje falla.

async function generarAdtA01Internacion(paciente) {
  try {
    const msg = builder.construirMensaje([
      builder.msh('ADT^A01', builder.siguienteControlId()),
      builder.pid(paciente.ci, paciente.nombre),
      builder.pv1('I', paciente.servicio, paciente.medico),
      builder.dg1('', paciente.diagnostico),
    ]);
    await registrarMensaje('ADT^A01', 'pacientes_internados', paciente.id, msg);
  } catch (err) {
    console.error(`[HL7] No se pudo generar ADT^A01 para internación #${paciente.id}:`, err.message);
  }
}

async function generarAdtA04Emergencia(triaje) {
  try {
    const msg = builder.construirMensaje([
      builder.msh('ADT^A04', builder.siguienteControlId()),
      builder.pid(triaje.ci, triaje.nombre, '', triaje.genero),
      builder.pv1('E', 'Emergencias', ''),
    ]);
    await registrarMensaje('ADT^A04', 'triaje', triaje.id, msg);
  } catch (err) {
    console.error(`[HL7] No se pudo generar ADT^A04 para triaje #${triaje.id}:`, err.message);
  }
}

async function generarOrmO01Laboratorio(solicitud) {
  try {
    const msg = builder.construirMensaje([
      builder.msh('ORM^O01', builder.siguienteControlId()),
      builder.pid(solicitud.ci, solicitud.paciente),
      builder.orc('NW'),
      builder.obr((solicitud.estudios || []).join('^')),
    ]);
    await registrarMensaje('ORM^O01', 'solicitudes_lab', solicitud.id, msg);
  } catch (err) {
    console.error(`[HL7] No se pudo generar ORM^O01 para solicitud de lab #${solicitud.id}:`, err.message);
  }
}

async function generarRdeO11Prescripcion(prescripcion) {
  try {
    const segmentos = [
      builder.msh('RDE^O11', builder.siguienteControlId()),
      builder.pid(prescripcion.pacienteId ? String(prescripcion.pacienteId) : '', prescripcion.pacienteNombre),
      builder.orc('NW'),
    ];
    for (const item of prescripcion.items ?? []) {
      segmentos.push(builder.rxe(item.medicamentoNombre, item.dosis, item.via, item.frecuencia));
    }
    const msg = builder.construirMensaje(segmentos);
    await registrarMensaje('RDE^O11', 'prescripciones', prescripcion.id, msg);
  } catch (err) {
    console.error(`[HL7] No se pudo generar RDE^O11 para prescripción #${prescripcion.id}:`, err.message);
  }
}

/**
 * Genera y envía el resultado de laboratorio como ORU^R01 — antes del pipeline
 * HL7 solo salía la orden (ORM^O01); el resultado nunca se expresaba en HL7.
 */
async function generarOruR01Resultado(resultado) {
  try {
    const segmentos = [
      builder.msh('ORU^R01', builder.siguienteControlId()),
      builder.pid(resultado.ci, resultado.paciente),
      builder.orc('CM'),
      builder.obr(resultado.estudio),
    ];
    (resultado.valores ?? []).forEach((v, i) => {
      segmentos.push(builder.obx(i + 1, 'ST', v.parametro, v.valor, '', v.referencia));
    });
    const msg = builder.construirMensaje(segmentos);
    await registrarMensaje('ORU^R01', 'resultados_lab', resultado.id, msg);
  } catch (err) {
    console.error(`[HL7] No se pudo generar ORU^R01 para resultado #${resultado.id}:`, err.message);
  }
}

module.exports = {
  listarMensajes,
  obtenerConfiguracion,
  actualizarConfiguracion,
  reenviarMensaje,
  generarAdtA01Internacion,
  generarAdtA04Emergencia,
  generarOrmO01Laboratorio,
  generarRdeO11Prescripcion,
  generarOruR01Resultado,
};
