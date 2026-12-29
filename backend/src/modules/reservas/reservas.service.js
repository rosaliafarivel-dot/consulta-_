const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { evaluarLimiteEdad } = require('../../utils/baja');
const { sqlDeRegistro } = require('../../middleware/sql-sede');
const planificacionesService = require('../planificaciones/planificaciones.service');

const MODALIDADES = ['presencial', 'virtual'];

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizarEspecialidad(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function requiereHojaReferencia(especialidad) {
  if (!especialidad) return false;
  // General y Familiar emiten la referencia; exigirla en estas consultas
  // bloquearía justamente el primer paso del circuito de derivación.
  if (esMedicinaGeneralOFamiliar(especialidad)) return false;
  const codigo = normalizarEspecialidad(especialidad.codigo).replace(/[^a-z0-9]/g, '');
  const nombre = normalizarEspecialidad(especialidad.nombre);
  const exentas = new Set(['odo', 'ped', 'gin', 'obs', 'eme', 'emergencia', 'emergencias']);
  return !exentas.has(codigo) && !/(odontolog|pediatr|ginecolog|obstetric|emergenc)/.test(nombre);
}

function esMedicinaGeneralOFamiliar(especialidad) {
  if (!especialidad) return false;
  const codigo = normalizarEspecialidad(especialidad.codigo).replace(/[^a-z0-9]/g, '');
  const nombre = normalizarEspecialidad(especialidad.nombre);
  return ['mg', 'mf', 'medicinageneral', 'medicinafamiliar'].includes(codigo) || /\b(general|familiar)\b/.test(nombre);
}

async function validarHojaReferencia(tx, referenciaId, personaId, especialidadDestino, { solicitudExtraId } = {}) {
  if (!requiereHojaReferencia(especialidadDestino)) return null;
  const id = Number(referenciaId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(400, 'referencia_requerida', 'Seleccione la hoja de referencia emitida por Medicina General o Familiar');
  }
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('reserva_referencia'), ${id}::int)`;

  const referencia = await tx.interconsulta.findUnique({
    where: { id },
    include: { medico: { include: { especialidad: true } } },
  });
  if (!referencia || referencia.pacienteId !== Number(personaId)) {
    throw new ApiError(409, 'referencia_no_valida', 'La hoja de referencia no corresponde al paciente seleccionado');
  }
  if (normalizarEspecialidad(referencia.especialidad?.nombre) !== normalizarEspecialidad(especialidadDestino.nombre)) {
    throw new ApiError(409, 'referencia_especialidad_invalida', 'La hoja de referencia corresponde a otra especialidad');
  }
  if (!['pendiente', 'aceptada'].includes(referencia.estado)) {
    throw new ApiError(409, 'referencia_no_vigente', 'La hoja de referencia ya no está vigente');
  }
  if (!esMedicinaGeneralOFamiliar(referencia.medico?.especialidad)) {
    throw new ApiError(409, 'referencia_emisor_invalido', 'La hoja debe ser emitida por un médico de Medicina General o Familiar');
  }
  const usada = await tx.reserva.findUnique({ where: { referenciaInterconsultaId: id }, select: { id: true } });
  if (usada) {
    throw new ApiError(409, 'referencia_ya_utilizada', 'Esta hoja de referencia ya se utilizó para otra reserva');
  }
  const solicitudUsada = await tx.fichajeSolicitudExtra.findFirst({
    where: {
      referenciaInterconsultaId: id,
      ...(solicitudExtraId ? { id: { not: Number(solicitudExtraId) } } : {}),
    },
    select: { id: true },
  });
  if (solicitudUsada) {
    throw new ApiError(409, 'referencia_ya_utilizada', 'Esta hoja de referencia ya está asociada a otra solicitud de ficha');
  }
  return id;
}

/**
 * Sin parámetros devuelve todas (comportamiento histórico). Con `desde`/`hasta`
 * (YYYY-MM-DD, ambos inclusive) devuelve solo ese rango: es lo que usa el
 * calendario, que pide un mes o una semana y no todo el historial. Cada fila
 * trae además el nombre y documento de la persona para no tener que resolverlos
 * uno por uno desde el cliente.
 */
async function listar({ desde, hasta } = {}) {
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

  const registros = await prisma.reserva.findMany({
    where,
    orderBy: [{ fecha: 'asc' }, { hora: 'asc' }, { id: 'asc' }],
    include: {
      persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, complemento: true } },
    },
  });
  return registros.map(mapReserva);
}

// Serializa también las reprogramaciones. Tras validar la sede de la persona,
// sólo se consulta la existencia de otra ficha, sin exponer datos de otras sedes.
async function verificarFichaDiaria(tx, personaId, fecha, excluirId = 0) {
  await sqlDeRegistro(tx, 'persona', { id: personaId }, async () => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('reserva_diaria'), ${personaId}::int)`;
    const [resultado] = await tx.$queryRaw`
      SELECT EXISTS (
        SELECT 1 FROM "reservas"
        WHERE rsr_persona_id = ${personaId} AND rsr_fecha = ${fecha.toISOString().slice(0, 10)}::date
          AND rsr_estado <> 'cancelada' AND rsr_id <> ${excluirId}
      ) AS ocupada`;
    if (resultado.ocupada) {
      throw new ApiError(409, 'reserva_diaria_existente', 'El paciente ya tiene una ficha reservada para ese día');
    }
  });
}

async function personaConDerechos({ personaId, ci }, cliente = prisma) {
  const persona = await cliente.persona.findFirst({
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
  const relacion = persona.relacionComoBeneficiario.find((r) => !['TERMINADA', 'BAJA'].includes(r.estado)) ?? null;
  const afiliacionCobertura = afiliacionPropia ?? relacion?.titular?.afiliaciones?.[0] ?? null;
  const vencidoPorEdad = !afiliacionPropia && relacion && evaluarLimiteEdad({
    ...relacion, fechaNacimiento: persona.fechaNacimiento,
  }).vencido;
  if (afiliacionCobertura?.estado !== 'ACTIVA' || vencidoPorEdad) {
    throw new ApiError(409, 'sin_derechos_vigentes',
      `${persona.nombres} ${persona.primerApellido} no tiene derechos vigentes`);
  }

  return persona;
}

/**
 * Crea una reserva contra un bloque de `PlanificacionMedica` real (ver módulo
 * `planificaciones`) en vez de aceptar médico/fecha/hora/turno libres: la hora debe
 * caer dentro del rango planificado y alinear con la duración de cita del bloque, y
 * la modalidad (presencial/virtual) consume atómicamente su cupo correspondiente.
 */
async function crear({ personaId, ci, planificacionId, hora, modalidad, observaciones, referenciaInterconsultaId, canal = 'ventanilla' }, opciones = {}) {
  if (personaId !== undefined && (!Number.isSafeInteger(Number(personaId)) || Number(personaId) <= 0)) {
    throw new ApiError(400, 'datos_invalidos', 'El identificador del paciente no es válido');
  }
  if (!MODALIDADES.includes(modalidad)) {
    throw new ApiError(400, 'modalidad_invalida', `modalidad debe ser uno de: ${MODALIDADES.join(', ')}`);
  }

  const cliente = opciones.transaccion ?? prisma;
  const persona = await personaConDerechos({ personaId, ci }, cliente);

  const bloque = await cliente.planificacionMedica.findUnique({
    where: { id: Number(planificacionId) },
    include: { especialidad: true },
  });
  if (!bloque || bloque.estado !== 'activo') {
    throw new ApiError(404, 'planificacion_no_encontrada', 'El bloque de planificación no existe o no está activo');
  }

  const horasValidas = planificacionesService.generarHoras(bloque.horaInicio, bloque.horaFin, bloque.duracionCitaMinutos);
  if (!horasValidas.includes(hora)) {
    throw new ApiError(400, 'hora_invalida', 'La hora no corresponde a un turno válido de ese bloque planificado');
  }

  const ausencia = await cliente.ausencia.findFirst({
    where: { medicoId: bloque.medicoId, fechaDesde: { lte: bloque.fecha }, fechaHasta: { gte: bloque.fecha } },
  });
  if (ausencia) {
    throw new ApiError(409, 'medico_ausente', 'El médico tiene una ausencia registrada en esa fecha');
  }

  const turno = planificacionesService.turnoDeHora(hora);
  const ejecutar = async (tx) => {
    await verificarFichaDiaria(tx, persona.id, bloque.fecha);
    const referenciaValidada = await validarHojaReferencia(
      tx, referenciaInterconsultaId, persona.id, bloque.especialidad,
      { solicitudExtraId: opciones.solicitudExtraId }
    );
    if (opciones.cupoExtra) {
      await sqlDeRegistro(tx, 'planificacionMedica', { id: bloque.id }, () =>
        tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fichaje_extra'), ${bloque.id}::int)`
      );
      const actualesExtra = await tx.reserva.count({
        where: { planificacionId: bloque.id, fichajeExtra: true, estado: { not: 'cancelada' } },
      });
      if (actualesExtra >= (bloque.fichajeCuposExtra ?? 0)) {
        throw new ApiError(409, 'sin_cupo_extra', 'No quedan cupos extraordinarios disponibles en este bloque');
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
        canal,
        observaciones: observaciones ?? '',
        referenciaInterconsultaId: referenciaValidada,
        ...(opciones.cupoExtra ? { fichajeExtra: true } : {}),
      },
    });
  };

  let creada;
  try {
    creada = opciones.transaccion ? await ejecutar(opciones.transaccion) : await prisma.$transaction(ejecutar);
  } catch (err) {
    if (err && err.code === 'P2002') {
      const target = err.meta?.target;
      if (String(target || '').includes('rsr_referencia_interconsulta_id') ||
          String(target || '').includes('referenciaInterconsultaId')) {
        throw new ApiError(409, 'referencia_ya_utilizada', 'Esta hoja de referencia ya se utilizó para otra reserva');
      }
      throw new ApiError(409, 'horario_ocupado', 'Ese horario ya está reservado');
    }
    throw err;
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

  if (actual.estado === 'cancelada' && estado !== 'cancelada') {
    throw new ApiError(409, 'reserva_cancelada', 'La ficha fue cancelada. Registre una nueva reserva para asignar un cupo.');
  }

  if (actual.fichajeEstado && actual.estado !== estado && (estado === 'atendida' || estado === 'no_asistio' || estado === 'pendiente')) {
    throw new ApiError(409, 'ficha_recibida', 'La ficha ya está en atención. Continúe desde Consulta Externa.');
  }
  if (['EN_CONSULTA', 'FINALIZADA'].includes(actual.fichajeEstado) && estado !== actual.estado) {
    throw new ApiError(409, 'consulta_en_curso', 'No se puede cambiar el estado de una consulta iniciada o finalizada.');
  }
  const actualizada = await tx.reserva.update({
    where: { id: Number(id), estado: actual.estado, fichajeEstado: actual.fichajeEstado },
    data: {
      estado,
      ...(estado !== 'confirmada' && actual.fichajeEstado && estado !== actual.estado ? { fichajeEstado: null } : {}),
      motivoInasistencia: estado === 'no_asistio' ? (motivoInasistencia ?? actual.motivoInasistencia ?? null) : null,
      motivoNoAsignada: estado === 'cancelada' ? (motivoNoAsignada ?? actual.motivoNoAsignada ?? null) : null,
    },
  });

  // Libera el cupo del bloque planificado solo al cancelar (una reserva "no_asistio"
  // sigue habiendo ocupado un cupo real que ya no puede reasignarse retroactivamente).
  if (estado === 'cancelada' && actual.estado !== 'cancelada' && actual.planificacionId && !actual.fichajeExtra) {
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
  if (actual.fichajeExtra && actual.planificacionId !== Number(planificacionId)) {
    throw new ApiError(409, 'cupo_extra_autorizado', 'El cupo extraordinario se autorizó para este bloque. Solicite uno nuevo para cambiar de bloque.');
  }
  if (actual.fichajeEstado) {
    throw new ApiError(409, 'consulta_iniciada', 'Ya se registró el ingreso. No se puede reprogramar la ficha.');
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
      await verificarFichaDiaria(tx, actual.personaId, bloque.fecha, actual.id);
      if (!mismoBloque) {
        await planificacionesService.reservarCupo(tx, bloque.id, actual.modalidad);
        if (actual.planificacionId) {
          await planificacionesService.liberarCupo(tx, actual.planificacionId, actual.modalidad);
        }
      }
      return tx.reserva.update({
        where: { id: actual.id, estado: actual.estado, planificacionId: actual.planificacionId, hora: actual.hora, fichajeEstado: actual.fichajeEstado },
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
    if (err?.code === 'P2025') {
      throw new ApiError(409, 'reserva_modificada', 'La reserva cambió. Actualice la agenda antes de reprogramarla.');
    }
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
    rsr_referencia_interconsulta_id: r.referenciaInterconsultaId ?? null,
    // Solo cuando la consulta incluyó a la persona (ver `listar`).
    ...(r.persona ? {
      rsr_persona_nombre: [r.persona.nombres, r.persona.primerApellido, r.persona.segundoApellido].filter(Boolean).join(' '),
      rsr_persona_documento: r.persona.numeroDocumento
        ? `${r.persona.numeroDocumento}${r.persona.complemento ? `-${r.persona.complemento}` : ''}`
        : null,
    } : {}),
  };
}

module.exports = { listar, crear, actualizarEstado, reprogramar, mapReserva, personaConDerechos, validarHojaReferencia };
