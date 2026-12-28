const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { validarAfiliadoParaConsulta } = require('./afiliado-consulta.helper');

function fechaLocalIso(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function numeroCarpetaBase(paciente) {
  return `HB-${paciente.matricula || `PER-${String(paciente.id).padStart(5, '0')}`}`;
}

function mapConsultorExterno(c) {
  return {
    cst_id: c.id,
    cst_nombre_completo: c.nombreCompleto,
    cst_especialidad_nombre: c.especialidadNombre,
    cst_especialidad_id: c.especialidadId,
    cst_direccion: c.direccion,
    cst_edificio: c.edificio,
    cst_piso_oficina: c.pisoOficina,
    cst_telefono: c.telefono,
    cst_horarios: c.horarios,
    cst_atencion_policlinico: c.atencionEnPoliclinico,
    cst_convenio_vigente: c.convenioVigente,
    cst_activo: c.activo,
    cst_observaciones: c.observaciones,
  };
}

function fechaLimiteQuinceDias(desde = new Date()) {
  const base = desde ? new Date(desde) : new Date();
  return new Date(base.getTime() + 15 * 86400000);
}

function mapCarpetaGarantia(reg, persona = null) {
  const limite = reg.fechaLimiteRetorno
    || (reg.carnetRetenido && (reg.fechaRetencion || reg.fechaApertura)
      ? fechaLimiteQuinceDias(reg.fechaRetencion || reg.fechaApertura)
      : null);
  let diasRestantes = null;
  let plazoVencido = false;
  if (reg.carnetRetenido && limite) {
    diasRestantes = Math.ceil((new Date(limite).getTime() - Date.now()) / 86400000);
    plazoVencido = diasRestantes < 0;
  }

  return {
    cgc_id: reg.id,
    cgc_persona_id: reg.personaId,
    cgc_reserva_id: reg.reservaId,
    cgc_interconsulta_id: reg.interconsultaId ?? null,
    cgc_numero_carpeta: reg.numeroCarpeta,
    cgc_estado_carpeta: reg.estadoCarpeta,
    cgc_en_cesantia: reg.enCesantia,
    cgc_carnet_retenido: reg.carnetRetenido,
    cgc_numero_documento_carnet: reg.numeroDocumentoCarnet,
    cgc_motivo_retencion: reg.motivoRetencion,
    cgc_file_detalle: reg.fileEntregadoDetalle ?? null,
    cgc_file_devuelto: Boolean(reg.fileDevuelto),
    cgc_informe_recibido: reg.informeRecibido ?? null,
    cgc_fecha_apertura: reg.fechaApertura ? reg.fechaApertura.toISOString() : null,
    cgc_fecha_retencion: reg.fechaRetencion ? reg.fechaRetencion.toISOString() : null,
    cgc_fecha_limite_retorno: limite ? new Date(limite).toISOString() : null,
    cgc_dias_restantes: diasRestantes,
    cgc_plazo_vencido: plazoVencido,
    cgc_fecha_devolucion: reg.fechaDevolucion ? reg.fechaDevolucion.toISOString() : null,
    cgc_observaciones: reg.observaciones,
    ...(persona ? {
      pacienteNombre: `${persona.nombres} ${persona.primerApellido}${persona.segundoApellido ? ' ' + persona.segundoApellido : ''}`,
      pacienteCi: persona.numeroDocumento || 'S/D',
      pacienteMatricula: persona.matricula || null,
    } : {}),
  };
}

async function obtenerEstadoAfiliado(personaId) {
  const paciente = await validarAfiliadoParaConsulta(personaId);

  const [carpetas, interconsultas, notas, labs, rx, alergias] = await Promise.all([
    prisma.carpetaGarantiaCarnet.findMany({
      where: { personaId: paciente.id },
      orderBy: { id: 'desc' },
      take: 10,
    }),
    prisma.interconsulta.findMany({
      where: { pacienteId: paciente.id },
      include: { especialidad: true, consultorExterno: true },
      orderBy: { id: 'desc' },
      take: 10,
    }),
    prisma.notaConsulta.findMany({
      where: { pacienteId: paciente.id },
      orderBy: { id: 'desc' },
      take: 10,
    }),
    typeof prisma.solicitudLaboratorio?.findMany === 'function'
      ? prisma.solicitudLaboratorio.findMany({
          where: { pacienteId: paciente.id },
          orderBy: { id: 'desc' },
          take: 8,
        }).catch(() => [])
      : [],
    typeof prisma.solicitudImagenologia?.findMany === 'function'
      ? prisma.solicitudImagenologia.findMany({
          where: { pacienteId: paciente.id },
          orderBy: { id: 'desc' },
          take: 8,
        }).catch(() => [])
      : [],
    typeof prisma.alergiaPaciente?.findMany === 'function'
      ? prisma.alergiaPaciente.findMany({
          where: { personaId: paciente.id, estado: 'activa' },
          orderBy: { id: 'asc' },
        }).catch(() => [])
      : [],
  ]);

  const ultimaNotaMedica = notas.find((n) => n.diagnosticoId != null || n.subjetivo || n.analisis || n.plan) || notas[0] || null;
  let ultimaAtencionDiagnostico = null;
  if (ultimaNotaMedica) {
    const [diag, resVinculada] = await Promise.all([
      ultimaNotaMedica.diagnosticoId && typeof prisma.diagnostico?.findUnique === 'function'
        ? prisma.diagnostico.findUnique({ where: { id: ultimaNotaMedica.diagnosticoId } }).catch(() => null)
        : null,
      ultimaNotaMedica.reservaId && typeof prisma.reserva?.findUnique === 'function'
        ? prisma.reserva.findUnique({
            where: { id: ultimaNotaMedica.reservaId },
            include: { medico: true, especialidad: true },
          }).catch(() => null)
        : null,
    ]);
    ultimaAtencionDiagnostico = {
      notaId: ultimaNotaMedica.id,
      fecha: ultimaNotaMedica.fecha instanceof Date ? ultimaNotaMedica.fecha.toISOString() : String(ultimaNotaMedica.fecha),
      subjetivo: ultimaNotaMedica.subjetivo ?? null,
      objetivo: ultimaNotaMedica.objetivo ?? null,
      analisis: ultimaNotaMedica.analisis ?? null,
      plan: ultimaNotaMedica.plan ?? null,
      indicaciones: ultimaNotaMedica.indicaciones ?? null,
      diagnosticoId: diag?.id ?? ultimaNotaMedica.diagnosticoId ?? null,
      diagnosticoCodigo: diag?.codigoCie10 ?? null,
      diagnosticoNombre: diag?.nombre ?? null,
      diagnosticoTipo: ultimaNotaMedica.diagnosticoTipo ?? null,
      reservaId: ultimaNotaMedica.reservaId ?? null,
      especialidadId: resVinculada?.especialidadId ?? null,
      especialidadNombre: resVinculada?.especialidad?.nombre ?? null,
      medicoNombre: resVinculada?.medico
        ? `${resVinculada.medico.nombre} ${resVinculada.medico.apellidoPaterno}`.trim()
        : null,
    };
  }

  const carpetaActiva = carpetas[0] || null;
  const esPrimeraVez = carpetas.length === 0 && notas.length === 0;
  const cicloPasos = {
    afiliadoVerificado: Boolean(paciente.derechos?.vigente),
    enCesantia: Boolean(paciente.derechos?.enCesantia),
    carpetaAbierta: carpetas.length > 0,
    consultaRegistrada: notas.length > 0,
    derivacionEmitida: interconsultas.length > 0,
  };

  return {
    paciente,
    numeroCarpetaSugerido: carpetaActiva?.numeroCarpeta || numeroCarpetaBase(paciente),
    carpetaActiva: carpetaActiva ? mapCarpetaGarantia(carpetaActiva) : null,
    historialCarpetas: carpetas.map(c => mapCarpetaGarantia(c)),
    esPrimeraVez,
    cicloPasos,
    ultimaAtencionDiagnostico,
    interconsultas: interconsultas.map(ic => ({
      itc_id: ic.id,
      itc_especialidad_nombre: ic.especialidad?.nombre || '—',
      itc_tipo_derivacion: ic.tipoDerivacion || 'INTERNA',
      itc_consultor_externo_nombre: ic.consultorExterno?.nombreCompleto || null,
      itc_destino_transferencia: ic.destinoTransferencia || null,
      itc_numero_dm11: ic.numeroDm11 || ic.codigoDerivacion || null,
      itc_motivo: ic.motivo,
      itc_estado: ic.estado,
      itc_fecha_solicitud: ic.fechaSolicitud.toISOString().slice(0, 10),
    })),
    cantidadNotasPrevias: notas.length,
    cantidadEstudiosRecientes: (labs?.length || 0) + (rx?.length || 0),
    alergias: (alergias || []).map(a => ({
      id: a.id,
      tipo: a.tipo,
      sustancia: a.sustancia,
      reaccion: a.reaccion ?? null,
      gravedad: a.gravedad,
      observaciones: a.observaciones ?? null,
    })),
  };
}

/**
 * Admisión directa desde Afiliaciones (sin cita previa web):
 * - Verifica afiliación/cesantía vigente.
 * - Registra apertura de carpeta base y emite la reserva del día para pasar a Signos Vitales / Consulta.
 */
async function admisionDirectaAfiliado(payload = {}, usuario = null) {
  const paciente = await validarAfiliadoParaConsulta(payload.personaId);
  const enCesantia = Boolean(paciente.derechos?.enCesantia);

  let especialidad = payload.especialidadId
    ? await prisma.especialidad.findUnique({ where: { id: Number(payload.especialidadId) } })
    : null;
  if (!especialidad) {
    especialidad = await prisma.especialidad.findFirst({
      where: { codigo: { in: ['MG', 'MGE9'] } },
      orderBy: { id: 'asc' },
    });
  }
  if (!especialidad) {
    throw new ApiError(404, 'especialidad_no_encontrada', 'No se encontró la especialidad Medicina General.');
  }

  const sedeObjetivo = usuario?.establecimientoId ? Number(usuario.establecimientoId) : 1;

  // Priorizar médico y consultorio activos de la misma sede para evitar que el filtro
  // multi-sede (`sede-afiliacion.js`) oculte la reserva en Signos Vitales / Consulta Médica.
  let medico = await prisma.medico.findFirst({
    where: { especialidadId: especialidad.id, estado: 'activo', sedeId: sedeObjetivo },
    orderBy: { id: 'asc' },
  });
  if (!medico) {
    medico = await prisma.medico.findFirst({
      where: { estado: 'activo', sedeId: sedeObjetivo },
      orderBy: { id: 'asc' },
    });
  }
  if (!medico) {
    medico = await prisma.medico.findFirst({ where: { especialidadId: especialidad.id, estado: 'activo' }, orderBy: { id: 'asc' } })
      || await prisma.medico.findFirst({ where: { estado: 'activo' }, orderBy: { id: 'asc' } });
  }

  let consultorio = await prisma.consultorio.findFirst({
    where: { especialidadId: especialidad.id, activo: true, sedeId: sedeObjetivo },
    orderBy: { id: 'asc' },
  });
  if (!consultorio) {
    consultorio = await prisma.consultorio.findFirst({
      where: { activo: true, sedeId: sedeObjetivo },
      orderBy: { id: 'asc' },
    });
  }
  if (!consultorio) {
    consultorio = await prisma.consultorio.findFirst({ where: { especialidadId: especialidad.id, activo: true }, orderBy: { id: 'asc' } })
      || await prisma.consultorio.findFirst({ where: { activo: true }, orderBy: { id: 'asc' } });
  }
  if (!medico || !consultorio) {
    throw new ApiError(409, 'recurso_no_disponible', 'No existe médico o consultorio activo configurado para admitir en Consulta Externa.');
  }

  const hoyStr = fechaLocalIso();
  const fechaDate = new Date(`${hoyStr}T00:00:00.000Z`);
  const existentesHoy = await prisma.reserva.findMany({
    where: { medicoId: medico.id, fecha: fechaDate },
    select: { hora: true },
  });
  const horasUsadas = new Set(existentesHoy.map(r => r.hora));

  const ahora = new Date();
  let minutosBase = ahora.getHours() * 60 + ahora.getMinutes();
  let horaLibre = '';
  for (let i = 0; i < 600; i++) {
    const m = (minutosBase + i) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const cand = `${hh}:${mm}`;
    if (!horasUsadas.has(cand)) {
      horaLibre = cand;
      break;
    }
  }
  if (!horaLibre) horaLibre = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;

  const resultado = await prisma.$transaction(async (tx) => {
    const reserva = await tx.reserva.create({
      data: {
        sedeId: usuario?.establecimientoId || consultorio.establecimientoId || 1,
        personaId: paciente.id,
        medicoId: medico.id,
        consultorioId: consultorio.id,
        especialidadId: especialidad.id,
        establecimientoId: consultorio.establecimientoId || usuario?.establecimientoId || 1,
        modalidad: 'presencial',
        fecha: fechaDate,
        hora: horaLibre,
        turno: horaLibre < '12:00' ? 'mañana' : 'tarde',
        estado: 'atendida',
        fichajeEstado: 'ESPERA_SIGNOS',
        canal: 'ventanilla',
        observaciones: payload.observaciones
          ? String(payload.observaciones).trim()
          : `Apertura de carpeta / Admisión directa desde Afiliaciones (${especialidad.nombre})`,
      },
    });

    const ahoraCarp = new Date();
    const carpeta = await tx.carpetaGarantiaCarnet.create({
      data: {
        sedeId: usuario?.establecimientoId || consultorio.establecimientoId || 1,
        personaId: paciente.id,
        reservaId: reserva.id,
        numeroCarpeta: String(payload.numeroCarpeta || numeroCarpetaBase(paciente)),
        estadoCarpeta: 'ABIERTA',
        enCesantia,
        carnetRetenido: false,
        numeroDocumentoCarnet: null,
        motivoRetencion: null,
        fileEntregadoDetalle: null,
        fechaApertura: ahoraCarp,
        fechaRetencion: null,
        fechaLimiteRetorno: null,
        usuarioRegistroId: usuario?.id ? Number(usuario.id) : null,
        observaciones: payload.observaciones ? String(payload.observaciones).trim() : null,
      },
    });

    return { reserva, carpeta };
  });

  try {
    const { notificar } = require('../fichaje/fichaje.socket');
    notificar(resultado.reserva.sedeId || resultado.reserva.establecimientoId, 'signos-vitales', 'turnos');
  } catch {
    // Opcional en entornos de prueba sin socket activo.
  }

  return {
    paciente,
    reserva: {
      rsr_id: resultado.reserva.id,
      rsr_persona_id: resultado.reserva.personaId,
      rsr_medico_id: resultado.reserva.medicoId,
      rsr_consultorio_id: resultado.reserva.consultorioId,
      rsr_especialidad_id: resultado.reserva.especialidadId,
      rsr_establecimiento_id: resultado.reserva.establecimientoId,
      rsr_fecha: hoyStr,
      rsr_hora: resultado.reserva.hora,
      rsr_modalidad: resultado.reserva.modalidad,
      rsr_estado: resultado.reserva.estado,
    },
    carpeta: mapCarpetaGarantia(resultado.carpeta),
    especialidad: {
      spc_id: especialidad.id,
      spc_codigo: especialidad.codigo,
      spc_nombre: especialidad.nombre,
    },
  };
}

async function listarConsultoresExternos({ incluirInactivos = false } = {}) {
  const where = incluirInactivos ? {} : { activo: true };
  const lista = await prisma.consultorExterno.findMany({
    where,
    orderBy: [{ especialidadNombre: 'asc' }, { nombreCompleto: 'asc' }],
  });
  return lista.map(mapConsultorExterno);
}

async function crearConsultorExterno(payload = {}) {
  const nombre = String(payload.cst_nombre_completo || payload.nombreCompleto || '').trim();
  const espNombre = String(payload.cst_especialidad_nombre || payload.especialidadNombre || '').trim();
  const direccion = String(payload.cst_direccion || payload.direccion || '').trim();
  if (!nombre || !espNombre || !direccion) {
    throw new ApiError(400, 'datos_invalidos', 'Nombre del médico, especialidad y dirección son obligatorios.');
  }
  const espIdRaw = payload.cst_especialidad_id ?? payload.especialidadId;
  let especialidadId = espIdRaw ? Number(espIdRaw) : null;
  if (!especialidadId) {
    const encontrada = await prisma.especialidad.findFirst({
      where: { nombre: { contains: espNombre, mode: 'insensitive' } },
      select: { id: true },
    });
    especialidadId = encontrada?.id || null;
  }

  const creado = await prisma.consultorExterno.create({
    data: {
      nombreCompleto: nombre,
      especialidadNombre: espNombre,
      especialidadId,
      direccion,
      edificio: payload.cst_edificio ?? payload.edificio ?? null,
      pisoOficina: payload.cst_piso_oficina ?? payload.pisoOficina ?? null,
      telefono: payload.cst_telefono ?? payload.telefono ?? null,
      horarios: payload.cst_horarios ?? payload.horarios ?? null,
      atencionEnPoliclinico: Boolean(payload.cst_atencion_policlinico ?? payload.atencionEnPoliclinico),
      convenioVigente: payload.cst_convenio_vigente !== undefined ? Boolean(payload.cst_convenio_vigente) : true,
      activo: payload.cst_activo !== undefined ? Boolean(payload.cst_activo) : true,
      observaciones: payload.cst_observaciones ?? payload.observaciones ?? null,
    },
  });
  return mapConsultorExterno(creado);
}

async function actualizarConsultorExterno(id, payload = {}) {
  const cstId = Number(id);
  const existente = await prisma.consultorExterno.findUnique({ where: { id: cstId } });
  if (!existente) {
    throw new ApiError(404, 'consultor_no_encontrado', 'El consultor externo no existe.');
  }
  const data = {};
  if (payload.cst_nombre_completo !== undefined) data.nombreCompleto = String(payload.cst_nombre_completo).trim();
  if (payload.cst_especialidad_nombre !== undefined) data.especialidadNombre = String(payload.cst_especialidad_nombre).trim();
  if (payload.cst_especialidad_id !== undefined) data.especialidadId = payload.cst_especialidad_id ? Number(payload.cst_especialidad_id) : null;
  if (payload.cst_direccion !== undefined) data.direccion = String(payload.cst_direccion).trim();
  if (payload.cst_edificio !== undefined) data.edificio = payload.cst_edificio || null;
  if (payload.cst_piso_oficina !== undefined) data.pisoOficina = payload.cst_piso_oficina || null;
  if (payload.cst_telefono !== undefined) data.telefono = payload.cst_telefono || null;
  if (payload.cst_horarios !== undefined) data.horarios = payload.cst_horarios || null;
  if (payload.cst_atencion_policlinico !== undefined) data.atencionEnPoliclinico = Boolean(payload.cst_atencion_policlinico);
  if (payload.cst_convenio_vigente !== undefined) data.convenioVigente = Boolean(payload.cst_convenio_vigente);
  if (payload.cst_activo !== undefined) data.activo = Boolean(payload.cst_activo);
  if (payload.cst_observaciones !== undefined) data.observaciones = payload.cst_observaciones || null;

  const actualizado = await prisma.consultorExterno.update({ where: { id: cstId }, data });
  return mapConsultorExterno(actualizado);
}

/**
 * Emite una Solicitud de Atención Externa (Form. DM-11) o Transferencia desde Admisiones:
 * - Valida afiliado vigente o en cesantía.
 * - Registra la derivación externa con su correlativo oficial DM-11 / TRF.
 */
async function emitirSolicitudDm11(payload = {}, usuario = null) {
  const paciente = await validarAfiliadoParaConsulta(payload.personaId);
  const tipoDerivacion = String(payload.tipoDerivacion || 'EXTERNA').toUpperCase() === 'TRANSFERENCIA'
    ? 'TRANSFERENCIA'
    : 'EXTERNA';
  const esTransferencia = tipoDerivacion === 'TRANSFERENCIA';
  const consultorId = payload.consultorExternoId ? Number(payload.consultorExternoId) : null;
  const destinoTransferencia = String(payload.destinoTransferencia || '').trim() || null;

  if (!esTransferencia && (!Number.isSafeInteger(consultorId) || consultorId <= 0)) {
    throw new ApiError(400, 'consultor_externo_requerido', 'Debe seleccionar el médico consultor externo para el Form. DM-11.');
  }
  if (esTransferencia && !consultorId && !destinoTransferencia) {
    throw new ApiError(400, 'destino_transferencia_requerido', 'Debe indicar el establecimiento, hospital o médico destino para emitir la Transferencia Médica.');
  }

  const consultor = consultorId
    ? await prisma.consultorExterno.findUnique({ where: { id: consultorId } })
    : null;
  if (consultorId && (!consultor || !consultor.activo || !consultor.convenioVigente)) {
    throw new ApiError(404, 'consultor_no_disponible', 'El consultor externo seleccionado no está disponible o vigente.');
  }

  let especialidadDestinoId = payload.especialidadDestinoId
    ? Number(payload.especialidadDestinoId)
    : consultor?.especialidadId || null;
  if (!especialidadDestinoId && consultor) {
    const espFallback = await prisma.especialidad.findFirst({
      where: { nombre: { contains: consultor.especialidadNombre, mode: 'insensitive' } },
      select: { id: true },
    });
    especialidadDestinoId = espFallback?.id || null;
  }
  if (!especialidadDestinoId) {
    const espGeneral = await prisma.especialidad.findFirst({ select: { id: true }, orderBy: { id: 'asc' } });
    especialidadDestinoId = espGeneral?.id || null;
  }
  if (!especialidadDestinoId) {
    throw new ApiError(409, 'especialidad_no_configurada', 'No se encontró especialidad asociada para la solicitud externa.');
  }

  const tiposDm11Validos = ['CONSULTA_EXTERNA', 'CONSULTA_ESTUDIOS', 'PROCEDIMIENTO', 'VALORACION', 'CONTROL', 'ESTUDIO', 'TRANSFERENCIA'];
  const tipoAtencion = tiposDm11Validos.includes(String(payload.tipoAtencionDm11 || '').toUpperCase())
    ? String(payload.tipoAtencionDm11).toUpperCase()
    : (esTransferencia ? 'TRANSFERENCIA' : 'CONSULTA_EXTERNA');
  const espLabel = consultor ? consultor.especialidadNombre.toUpperCase() : 'ATENCIÓN EXTERNA';
  const motivoLimpio = String(payload.motivo || '').trim()
    || (esTransferencia
      ? `TRANSFERENCIA MÉDICA EXTERNA — ${destinoTransferencia || consultor?.nombreCompleto || espLabel}`
      : tipoAtencion === 'CONTROL'
        ? `CONTROL POR ESPECIALIDAD - ${espLabel}`
        : `VALORACIÓN POR ESPECIALIDAD - ${espLabel}`);
  const medicoSolicitante = String(payload.medicoSolicitante || '').trim()
    || (usuario ? `${usuario.nombre || ''} ${usuario.apellido || ''}`.trim() : '')
    || 'Médico Tratante CSCyRA';
  const lugarFunciones = String(payload.lugarFunciones || 'LA PAZ').trim().toUpperCase();
  const docsDefault = esTransferencia
    ? 'Hoja de Transferencia Médica + Historia Base + Estudios/Placas'
    : 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas';

  const anio = new Date().getFullYear();
  const ahora = new Date();
  const resultado = await prisma.$transaction(async (tx) => {
    const creada = await tx.interconsulta.create({
      data: {
        sedeId: usuario?.establecimientoId || 1,
        pacienteId: paciente.id,
        pacienteNombre: paciente.nombreCompleto,
        medicoSolicitante,
        especialidadId: especialidadDestinoId,
        especialidadOrigenId: payload.especialidadOrigenId ? Number(payload.especialidadOrigenId) : null,
        motivo: motivoLimpio,
        urgente: Boolean(payload.urgente),
        estado: 'pendiente',
        fechaSolicitud: ahora,
        tipoDerivacion,
        consultorExternoId: consultor?.id ?? null,
        destinoTransferencia,
        documentosAdjuntos: payload.documentosAdjuntos
          ? String(payload.documentosAdjuntos).trim()
          : docsDefault,
        tipoAtencionDm11: tipoAtencion,
        lugarFunciones,
        carpetaGarantiaId: null,
      },
    });

    const numeroDoc = `${esTransferencia ? 'TRF' : 'DM11'}-${anio}-${String(creada.id).padStart(5, '0')}`;
    const actualizada = await tx.interconsulta.update({
      where: { id: creada.id },
      data: {
        codigoDerivacion: numeroDoc,
        numeroDm11: esTransferencia ? null : numeroDoc,
      },
      include: {
        especialidad: { select: { id: true, nombre: true, codigo: true } },
        consultorExterno: true,
      },
    });

    return { interconsulta: actualizada, carpeta: null };
  });

  return {
    interconsulta: {
      itc_id: resultado.interconsulta.id,
      itc_paciente_id: resultado.interconsulta.pacienteId,
      itc_paciente_nombre: resultado.interconsulta.pacienteNombre,
      itc_medico_solicitante: resultado.interconsulta.medicoSolicitante,
      itc_especialidad_id: resultado.interconsulta.especialidadId,
      itc_especialidad_nombre: resultado.interconsulta.especialidad?.nombre,
      itc_motivo: resultado.interconsulta.motivo,
      itc_urgente: resultado.interconsulta.urgente,
      itc_estado: resultado.interconsulta.estado,
      itc_fecha_solicitud: resultado.interconsulta.fechaSolicitud.toISOString().slice(0, 10),
      itc_tipo_derivacion: resultado.interconsulta.tipoDerivacion,
      itc_tipo_atencion_dm11: resultado.interconsulta.tipoAtencionDm11,
      itc_numero_dm11: resultado.interconsulta.numeroDm11,
      itc_codigo_derivacion: resultado.interconsulta.codigoDerivacion,
      itc_lugar_funciones: resultado.interconsulta.lugarFunciones,
      itc_destino_transferencia: resultado.interconsulta.destinoTransferencia,
      itc_carpeta_garantia_id: resultado.interconsulta.carpetaGarantiaId,
      itc_consultor_externo_id: resultado.interconsulta.consultorExternoId,
      itc_consultor_externo: resultado.interconsulta.consultorExterno ? mapConsultorExterno(resultado.interconsulta.consultorExterno) : null,
    },
    carpeta: null,
  };
}

module.exports = {
  obtenerEstadoAfiliado,
  admisionDirectaAfiliado,
  emitirSolicitudDm11,
  listarConsultoresExternos,
  crearConsultorExterno,
  actualizarConsultorExterno,
  mapConsultorExterno,
};
