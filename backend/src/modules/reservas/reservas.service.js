const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const planificacionesService = require('../planificaciones/planificaciones.service');

const MODALIDADES = ['presencial', 'virtual'];

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function notificarFichaje(sedeId, ...secciones) {
  if (!sedeId) return;
  try {
    const { notificar } = require('../fichaje/fichaje.socket');
    notificar(sedeId, ...secciones);
  } catch {
    // El módulo socket es opcional en pruebas unitarias aisladas.
  }
}

async function validarPersonaConDerechos({ personaId, ci }) {
  const persona = await prisma.persona.findFirst({
    where: personaId !== undefined ? { id: Number(personaId) } : { numeroDocumento: ci },
    include: {
      afiliaciones: { where: { fechaFin: null } },
      relacionComoBeneficiario: {
        where: { fechaFin: null },
        include: { titular: { include: { afiliaciones: { where: { fechaFin: null } } } } },
      },
    },
  });
  if (!persona) {
    throw new ApiError(404, 'persona_no_encontrada', `No existe una persona con documento ${ci ?? personaId}`);
  }

  const afiliacionPropia = persona.afiliaciones[0] ?? null;
  const relacion = persona.relacionComoBeneficiario.find((r) => r.estado !== 'TERMINADA') ?? null;
  const afiliacionCobertura = afiliacionPropia ?? relacion?.titular?.afiliaciones?.[0] ?? null;
  if (afiliacionCobertura?.estado !== 'ACTIVA') {
    throw new ApiError(409, 'sin_derechos_vigentes',
      `${persona.nombres} ${persona.primerApellido} no tiene derechos vigentes`);
  }
  return persona;
}

/**
 * Sin parámetros devuelve todas (comportamiento histórico). Con `desde`/`hasta`
 * (YYYY-MM-DD, ambos inclusive) devuelve solo ese rango: es lo que usa el
 * calendario, que pide un mes o una semana y no todo el historial. Cada fila
 * trae además el nombre y documento de la persona para no tener que resolverlos
 * uno por uno desde el cliente.
 */
async function listar({ desde, hasta, especialidadId, estado } = {}) {
  [['desde', desde], ['hasta', hasta]].forEach(([campo, valor]) => {
    if (valor !== undefined && !FECHA_REGEX.test(valor)) {
      throw new ApiError(400, 'fecha_invalida', `${campo} debe tener formato YYYY-MM-DD`);
    }
  });
  if (desde && hasta && desde > hasta) {
    throw new ApiError(400, 'rango_invalido', 'desde no puede ser posterior a hasta');
  }

  const where = {};
  if (desde || hasta) {
    where.fecha = {
      ...(desde ? { gte: new Date(`${desde}T00:00:00.000Z`) } : {}),
      // `hasta` es inclusivo. Usar el inicio del día siguiente evita excluir
      // reservas posteriores a medianoche en la fecha final.
      ...(hasta ? { lt: new Date(Date.parse(`${hasta}T00:00:00.000Z`) + 86400000) } : {}),
    };
  }
  if (especialidadId && String(especialidadId).toUpperCase() !== 'TODAS') {
    const espNum = Number(especialidadId);
    if (Number.isSafeInteger(espNum) && espNum > 0) {
      where.especialidadId = espNum;
    }
  }
  if (estado) {
    const listaEstados = String(estado)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => ESTADOS_VALIDOS.includes(s));
    if (listaEstados.length === 1) {
      where.estado = listaEstados[0];
    } else if (listaEstados.length > 1) {
      where.estado = { in: listaEstados };
    }
  }

  const registros = await prisma.reserva.findMany({
    where,
    orderBy: [{ fecha: 'asc' }, { hora: 'asc' }, { id: 'asc' }],
    include: {
      persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, complemento: true } },
    },
  });
  return registros.map(mapReserva);
}

/**
 * Crea una reserva contra un bloque de `PlanificacionMedica` real (ver módulo
 * `planificaciones`) en vez de aceptar médico/fecha/hora/turno libres: la hora debe
 * caer dentro del rango planificado y alinear con la duración de cita del bloque, y
 * la modalidad (presencial/virtual) consume atómicamente su cupo correspondiente.
 */
async function crear({ personaId, ci, planificacionId, hora, modalidad, observaciones }, { transaccion, cupoExtra = false } = {}) {
  if (personaId !== undefined && (!Number.isSafeInteger(Number(personaId)) || Number(personaId) <= 0)) {
    throw new ApiError(400, 'datos_invalidos', 'El identificador del paciente no es válido');
  }
  if (!MODALIDADES.includes(modalidad)) {
    throw new ApiError(400, 'modalidad_invalida', `modalidad debe ser uno de: ${MODALIDADES.join(', ')}`);
  }

  const persona = await validarPersonaConDerechos({ personaId, ci });

  const bloque = await prisma.planificacionMedica.findUnique({ where: { id: Number(planificacionId) } });
  if (!bloque || bloque.estado !== 'activo') {
    throw new ApiError(404, 'planificacion_no_encontrada', 'El bloque de planificación no existe o no está activo');
  }

  const horasValidas = planificacionesService.generarHoras(bloque.horaInicio, bloque.horaFin, bloque.duracionCitaMinutos);
  if (!horasValidas.includes(hora)) {
    throw new ApiError(400, 'hora_invalida', 'La hora no corresponde a un turno válido de ese bloque planificado');
  }

  const ausencia = await prisma.ausencia.findFirst({
    where: { medicoId: bloque.medicoId, fechaDesde: { lte: bloque.fecha }, fechaHasta: { gte: bloque.fecha } },
  });
  if (ausencia) {
    throw new ApiError(409, 'medico_ausente', 'El médico tiene una ausencia registrada en esa fecha');
  }

  const turno = planificacionesService.turnoDeHora(hora);

  const ejecutarEnTx = async (tx) => {
    if (cupoExtra) {
      const usadosExtra = await tx.reserva.count({
        where: { planificacionId: bloque.id, fichajeExtra: true, estado: { not: 'cancelada' } },
      });
      if (usadosExtra >= (bloque.fichajeCuposExtra ?? 0)) {
        throw new ApiError(409, 'sin_cupo_extra', 'Se agotaron los cupos extraordinarios para este bloque');
      }
    } else {
      await planificacionesService.reservarCupo(tx, bloque.id, modalidad);
    }

    return tx.reserva.create({
      data: {
        personaId: persona.id,
        medicoId: bloque.medicoId,
        consultorioId: bloque.consultorioId,
        especialidadId: bloque.especialidadId,
        establecimientoId: bloque.establecimientoId,
        planificacionId: bloque.id,
        modalidad,
        fecha: bloque.fecha,
        hora,
        turno,
        estado: 'confirmada',
        fichajeEstado: 'ESPERA_SIGNOS',
        fichajeExtra: Boolean(cupoExtra),
        canal: 'ventanilla',
        observaciones: observaciones ?? '',
      },
    });
  };

  let creada;
  try {
    creada = transaccion ? await ejecutarEnTx(transaccion) : await prisma.$transaction(ejecutarEnTx);
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(409, 'horario_ocupado', 'Ese horario ya está reservado');
    }
    throw err;
  }

  if (!transaccion) {
    notificarFichaje(creada.sedeId ?? creada.establecimientoId, 'signos-vitales', 'turnos');
  }
  return mapReserva(creada);
}

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];

/**
 * `tx` opcional: cliente de transacción Prisma (`prisma.$transaction(async (tx) => ...)`).
 * Permite que llamadores (p.ej. interconsultas.service) hagan participar esta
 * actualización en su propia transacción, en vez de ejecutarla como operación
 * aislada que podría quedar inconsistente con la operación que la originó.
 */
async function actualizarEstado(id, { estado, motivoInasistencia, motivoNoAsignada }, tx = prisma) {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const actual = await tx.reserva.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'reserva_no_encontrada', 'La reserva no existe');
  }

  const actualizada = await tx.reserva.update({
    where: { id: Number(id) },
    data: {
      estado,
      motivoInasistencia: estado === 'no_asistio' ? (motivoInasistencia ?? actual.motivoInasistencia ?? null) : null,
      motivoNoAsignada: estado === 'cancelada' ? (motivoNoAsignada ?? actual.motivoNoAsignada ?? null) : null,
      ...(estado === 'cancelada' || estado === 'no_asistio' ? { fichajeEstado: null } : {}),
      ...(estado === 'atendida' && !actual.fichajeEstado ? { fichajeEstado: 'ESPERA_SIGNOS' } : {}),
    },
  });

  if (estado === 'atendida') {
    notificarFichaje(actualizada.sedeId ?? actualizada.establecimientoId, 'signos-vitales', 'turnos');
  }

  // Libera el cupo del bloque planificado solo al cancelar (una reserva "no_asistio"
  // sigue habiendo ocupado un cupo real que ya no puede reasignarse retroactivamente).
  if (estado === 'cancelada' && actual.estado !== 'cancelada' && actual.planificacionId) {
    await planificacionesService.liberarCupo(tx, actual.planificacionId, actual.modalidad);
  }

  return mapReserva(actualizada);
}

const ESTADOS_REPROGRAMABLES = ['pendiente', 'confirmada'];

/**
 * Mueve una reserva a otro bloque planificado y/u otra hora, con las mismas
 * reglas que `crear` (hora válida del bloque, médico sin ausencia, cupo de la
 * modalidad) y de forma atómica: el cupo del bloque nuevo se toma y el del
 * anterior se libera en la misma transacción. Si solo cambia la hora dentro del
 * mismo bloque, no se toca ningún cupo.
 *
 * Solo se reprograma lo que aún no ocurrió: una cita atendida, cancelada o con
 * inasistencia ya es historia y moverla falsearía los indicadores.
 */
async function reprogramar(id, { planificacionId, hora }) {
  const actual = await prisma.reserva.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'reserva_no_encontrada', 'La reserva no existe');
  }
  if (!ESTADOS_REPROGRAMABLES.includes(actual.estado)) {
    throw new ApiError(409, 'estado_no_reprogramable',
      `Solo se reprograman reservas ${ESTADOS_REPROGRAMABLES.join(' o ')}; esta está ${actual.estado}`);
  }

  const bloque = await prisma.planificacionMedica.findUnique({ where: { id: Number(planificacionId) } });
  if (!bloque || bloque.estado !== 'activo') {
    throw new ApiError(404, 'planificacion_no_encontrada', 'El bloque de planificación no existe o no está activo');
  }

  const horasValidas = planificacionesService.generarHoras(bloque.horaInicio, bloque.horaFin, bloque.duracionCitaMinutos);
  if (!horasValidas.includes(hora)) {
    throw new ApiError(400, 'hora_invalida', 'La hora no corresponde a un turno válido de ese bloque planificado');
  }

  const mismoBloque = actual.planificacionId === bloque.id;
  if (mismoBloque && actual.hora === hora) {
    throw new ApiError(400, 'sin_cambios', 'La reserva ya está en ese bloque y hora');
  }

  const ausencia = await prisma.ausencia.findFirst({
    where: { medicoId: bloque.medicoId, fechaDesde: { lte: bloque.fecha }, fechaHasta: { gte: bloque.fecha } },
  });
  if (ausencia) {
    throw new ApiError(409, 'medico_ausente', 'El médico tiene una ausencia registrada en esa fecha');
  }

  let movida;
  try {
    movida = await prisma.$transaction(async (tx) => {
      if (!mismoBloque) {
        await planificacionesService.reservarCupo(tx, bloque.id, actual.modalidad);
        if (actual.planificacionId) {
          await planificacionesService.liberarCupo(tx, actual.planificacionId, actual.modalidad);
        }
      }
      return tx.reserva.update({
        where: { id: actual.id },
        data: {
          medicoId: bloque.medicoId,
          consultorioId: bloque.consultorioId,
          especialidadId: bloque.especialidadId,
          establecimientoId: bloque.establecimientoId,
          planificacionId: bloque.id,
          fecha: bloque.fecha,
          hora,
          turno: planificacionesService.turnoDeHora(hora),
        },
      });
    });
  } catch (err) {
    if (err && err.code === 'P2002') {
      throw new ApiError(409, 'horario_ocupado', 'Ese horario ya está reservado');
    }
    throw err;
  }

  return mapReserva(movida);
}

function mapReserva(r) {
  return {
    rsr_id: r.id,
    rsr_persona_id: r.personaId,
    rsr_medico_id: r.medicoId,
    rsr_consultorio_id: r.consultorioId,
    rsr_especialidad_id: r.especialidadId,
    rsr_establecimiento_id: r.establecimientoId,
    rsr_planificacion_id: r.planificacionId,
    rsr_modalidad: r.modalidad,
    rsr_fecha: r.fecha.toISOString().slice(0, 10),
    rsr_hora: r.hora,
    rsr_turno: r.turno,
    rsr_estado: r.estado,
    rsr_canal: r.canal,
    rsr_observaciones: r.observaciones,
    rsr_creado_en: r.creadoEn.toISOString(),
    rsr_motivo_inasistencia: r.motivoInasistencia,
    rsr_motivo_no_asignada: r.motivoNoAsignada,
    rsr_fichaje_estado: r.fichajeEstado ?? null,
    rsr_fichaje_extra: Boolean(r.fichajeExtra),
    // Solo cuando la consulta incluyó a la persona (ver `listar`).
    ...(r.persona ? {
      rsr_persona_nombre: [r.persona.nombres, r.persona.primerApellido, r.persona.segundoApellido].filter(Boolean).join(' '),
      rsr_persona_documento: r.persona.numeroDocumento
        ? `${r.persona.numeroDocumento}${r.persona.complemento ? `-${r.persona.complemento}` : ''}`
        : null,
    } : {}),
  };
}

module.exports = { listar, crear, actualizarEstado, reprogramar, validarPersonaConDerechos, mapReserva };
