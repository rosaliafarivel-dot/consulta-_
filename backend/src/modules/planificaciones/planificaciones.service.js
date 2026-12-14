const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS = ['activo', 'suspendido'];
const HORA_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function fechaValida(valor) {
  const texto = valor instanceof Date ? valor.toISOString().slice(0, 10) : valor;
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    throw new ApiError(400, 'fecha_invalida', 'Indica una fecha válida con formato AAAA-MM-DD');
  }
  const fecha = new Date(texto);
  if (!Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha indicada no existe');
  }
  return fecha;
}

function idValido(valor, campo) {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(400, 'datos_invalidos', `Selecciona un ${campo} válido`);
  }
  return id;
}

async function validarAusencia(medicoId, fecha) {
  const ausencia = await prisma.ausencia.findFirst({
    where: { medicoId, fechaDesde: { lte: fecha }, fechaHasta: { gte: fecha } },
  });
  if (ausencia) {
    throw new ApiError(409, 'medico_ausente', 'El médico tiene una ausencia registrada en esa fecha. Selecciona otra fecha o médico.');
  }
}

function horaAMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/** Genera las horas de inicio de cada cita que cabe completa dentro de [horaInicio, horaFin). */
function generarHoras(horaInicio, horaFin, duracionMinutos) {
  const inicio = horaAMinutos(horaInicio);
  const fin = horaAMinutos(horaFin);
  const horas = [];
  for (let m = inicio; m + duracionMinutos <= fin; m += duracionMinutos) {
    const h = String(Math.floor(m / 60)).padStart(2, '0');
    const min = String(m % 60).padStart(2, '0');
    horas.push(`${h}:${min}`);
  }
  return horas;
}

function turnoDeHora(hora) {
  const minutos = horaAMinutos(hora);
  if (minutos < 12 * 60) return 'mañana';
  if (minutos < 19 * 60) return 'tarde';
  return 'noche';
}

function validarDatos({ fecha, horaInicio, horaFin, duracionCitaMinutos, cuposPresenciales, cuposVirtuales }) {
  if (!fecha) throw new ApiError(400, 'datos_invalidos', 'fecha es requerida');
  fechaValida(fecha);
  if (!HORA_REGEX.test(horaInicio) || !HORA_REGEX.test(horaFin)) {
    throw new ApiError(400, 'datos_invalidos', 'horaInicio/horaFin deben tener formato HH:mm');
  }
  if (horaAMinutos(horaInicio) >= horaAMinutos(horaFin)) {
    throw new ApiError(400, 'rango_horario_invalido', 'horaInicio debe ser anterior a horaFin');
  }
  if (!Number.isInteger(duracionCitaMinutos) || duracionCitaMinutos <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'duracionCitaMinutos debe ser un entero positivo');
  }
  if (!Number.isInteger(cuposPresenciales) || cuposPresenciales < 0 || !Number.isInteger(cuposVirtuales) || cuposVirtuales < 0) {
    throw new ApiError(400, 'datos_invalidos', 'cuposPresenciales/cuposVirtuales deben ser enteros >= 0');
  }
  if (cuposPresenciales + cuposVirtuales === 0) {
    throw new ApiError(400, 'sin_cupos', 'Debe haber al menos un cupo presencial o virtual');
  }
  if (!generarHoras(horaInicio, horaFin, duracionCitaMinutos).length) {
    throw new ApiError(400, 'rango_horario_invalido', 'La duración de la cita excede el horario del bloque');
  }
}

/** Dos bloques se solapan si comparten fecha y sus rangos [horaInicio, horaFin) se cruzan. */
function seSolapan(a, b) {
  return horaAMinutos(a.horaInicio) < horaAMinutos(b.horaFin) && horaAMinutos(a.horaFin) > horaAMinutos(b.horaInicio);
}

async function validarSolapamiento({ medicoId, consultorioId, fecha, horaInicio, horaFin, excluirId }) {
  const candidatos = await prisma.planificacionMedica.findMany({
    where: {
      fecha,
      estado: 'activo',
      id: excluirId ? { not: excluirId } : undefined,
      OR: [{ medicoId }, { consultorioId }],
    },
  });
  const nuevo = { horaInicio, horaFin };
  const conMedico = candidatos.find(c => c.medicoId === medicoId && seSolapan(c, nuevo));
  if (conMedico) {
    throw new ApiError(409, 'medico_con_solapamiento', `El médico ya tiene el bloque ${conMedico.id} (${conMedico.horaInicio}–${conMedico.horaFin}) en esa fecha. Cambie el horario o revise ese bloque.`);
  }
  const conConsultorio = candidatos.find(c => c.consultorioId === consultorioId && seSolapan(c, nuevo));
  if (conConsultorio) {
    throw new ApiError(409, 'consultorio_con_solapamiento', `El consultorio ya está asignado al bloque ${conConsultorio.id} (${conConsultorio.horaInicio}–${conConsultorio.horaFin}) en esa fecha. Seleccione otro consultorio u horario.`);
  }
}

async function listar({ medicoId, especialidadId, establecimientoId, fecha } = {}) {
  const registros = await prisma.planificacionMedica.findMany({
    where: {
      medicoId: medicoId ? Number(medicoId) : undefined,
      especialidadId: especialidadId ? Number(especialidadId) : undefined,
      establecimientoId: establecimientoId ? Number(establecimientoId) : undefined,
      fecha: fecha ? new Date(fecha) : undefined,
    },
    orderBy: [{ fecha: 'asc' }, { horaInicio: 'asc' }],
  });
  return registros.map(mapPlanificacion);
}

async function crear(datos) {
  const establecimientoId = idValido(datos.establecimientoId, 'establecimiento');
  const especialidadId = idValido(datos.especialidadId, 'especialidad');
  const consultorioId = idValido(datos.consultorioId, 'consultorio');
  const medicoId = idValido(datos.medicoId, 'médico');
  const { fecha, horaInicio, horaFin, duracionCitaMinutos, cuposPresenciales, cuposVirtuales } = datos;
  validarDatos(datos);

  const medico = await prisma.medico.findUnique({ where: { id: Number(medicoId) } });
  if (!medico) throw new ApiError(404, 'medico_no_encontrado', 'El médico no existe');
  const especialidad = await prisma.especialidad.findUnique({ where: { id: Number(especialidadId) } });
  if (!especialidad) throw new ApiError(404, 'especialidad_no_encontrada', 'La especialidad no existe');
  const consultorio = await prisma.consultorio.findUnique({ where: { id: Number(consultorioId) } });
  if (!consultorio) throw new ApiError(404, 'consultorio_no_encontrado', 'El consultorio no existe');
  const establecimiento = await prisma.establecimiento.findUnique({ where: { id: Number(establecimientoId) } });
  if (!establecimiento) throw new ApiError(404, 'establecimiento_no_encontrado', 'El establecimiento no existe');

  const fechaDate = fechaValida(fecha);
  await validarAusencia(medico.id, fechaDate);
  await validarSolapamiento({ medicoId: medico.id, consultorioId: consultorio.id, fecha: fechaDate, horaInicio, horaFin });

  const creado = await prisma.planificacionMedica.create({
    data: {
      establecimientoId: establecimiento.id,
      especialidadId: especialidad.id,
      consultorioId: consultorio.id,
      medicoId: medico.id,
      fecha: fechaDate,
      horaInicio,
      horaFin,
      duracionCitaMinutos: Number(duracionCitaMinutos),
      cuposPresenciales: Number(cuposPresenciales),
      cuposVirtuales: Number(cuposVirtuales),
    },
  });
  return mapPlanificacion(creado);
}

async function actualizar(id, datos) {
  const actual = await prisma.planificacionMedica.findUnique({ where: { id: Number(id) } });
  if (!actual) throw new ApiError(404, 'planificacion_no_encontrada', 'La planificación no existe');

  const horaInicio = datos.horaInicio ?? actual.horaInicio;
  const horaFin = datos.horaFin ?? actual.horaFin;
  const duracionCitaMinutos = datos.duracionCitaMinutos !== undefined ? Number(datos.duracionCitaMinutos) : actual.duracionCitaMinutos;
  const cuposPresenciales = datos.cuposPresenciales !== undefined ? Number(datos.cuposPresenciales) : actual.cuposPresenciales;
  const cuposVirtuales = datos.cuposVirtuales !== undefined ? Number(datos.cuposVirtuales) : actual.cuposVirtuales;
  const fecha = datos.fecha !== undefined ? fechaValida(datos.fecha) : actual.fecha;
  const consultorioId = datos.consultorioId !== undefined ? idValido(datos.consultorioId, 'consultorio') : actual.consultorioId;

  validarDatos({ fecha, horaInicio, horaFin, duracionCitaMinutos, cuposPresenciales, cuposVirtuales });

  if (cuposPresenciales < actual.cuposPresencialesOcupados) {
    throw new ApiError(409, 'cupos_por_debajo_de_ocupados', `No se puede bajar cuposPresenciales por debajo de los ya ocupados (${actual.cuposPresencialesOcupados})`);
  }
  if (cuposVirtuales < actual.cuposVirtualesOcupados) {
    throw new ApiError(409, 'cupos_por_debajo_de_ocupados', `No se puede bajar cuposVirtuales por debajo de los ya ocupados (${actual.cuposVirtualesOcupados})`);
  }

  if (actual.estado === 'activo') await validarAusencia(actual.medicoId, fecha);
  await validarSolapamiento({ medicoId: actual.medicoId, consultorioId, fecha, horaInicio, horaFin, excluirId: actual.id });

  const actualizado = await prisma.planificacionMedica.update({
    where: { id: actual.id },
    data: { consultorioId, fecha, horaInicio, horaFin, duracionCitaMinutos, cuposPresenciales, cuposVirtuales },
  });
  return mapPlanificacion(actualizado);
}

async function cambiarEstado(id, estado) {
  if (!ESTADOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS.join(', ')}`);
  }
  const actual = await prisma.planificacionMedica.findUnique({ where: { id: Number(id) } });
  if (!actual) throw new ApiError(404, 'planificacion_no_encontrada', 'La planificación no existe');
  if (estado === 'activo') {
    await validarAusencia(actual.medicoId, actual.fecha);
    await validarSolapamiento({ ...actual, excluirId: actual.id });
  } else {
    const resultado = await prisma.planificacionMedica.updateMany({
      where: {
        id: actual.id,
        cuposPresencialesOcupados: 0,
        cuposVirtualesOcupados: 0,
        reservas: { none: { estado: { not: 'cancelada' } } },
      },
      data: { estado },
    });
    if (!resultado.count) {
      throw new ApiError(409, 'planificacion_con_reservas', 'No se puede suspender una planificación con fichas reservadas');
    }
    return mapPlanificacion({ ...actual, estado });
  }
  const actualizado = await prisma.planificacionMedica.update({ where: { id: actual.id }, data: { estado } });
  return mapPlanificacion(actualizado);
}

/**
 * Disponibilidad real para "Nueva Reserva": para cada bloque activo que matchee los
 * filtros, genera las horas discretas del rango y los cupos restantes por modalidad,
 * excluyendo fechas donde el médico tiene una Ausencia registrada (antes nunca se
 * consultaba esa tabla al reservar).
 */
async function obtenerDisponibilidad({ especialidadId, medicoId, fecha, establecimientoId } = {}) {
  // Se exige especialidadId o fecha: sin ninguno de los dos, la consulta traería
  // todos los bloques futuros de todas las especialidades sin ningún filtro real.
  if (!especialidadId && !fecha) {
    throw new ApiError(400, 'datos_invalidos', 'especialidadId o fecha son requeridos');
  }

  const bloques = await prisma.planificacionMedica.findMany({
    where: {
      especialidadId: especialidadId ? Number(especialidadId) : undefined,
      medicoId: medicoId ? Number(medicoId) : undefined,
      establecimientoId: establecimientoId ? Number(establecimientoId) : undefined,
      estado: 'activo',
      fecha: fecha ? new Date(fecha) : { gte: new Date(new Date().toISOString().slice(0, 10)) },
    },
    include: { medico: true, consultorio: true, especialidad: true },
    orderBy: [{ fecha: 'asc' }, { horaInicio: 'asc' }],
  });
  if (bloques.length === 0) return [];

  const medicoIds = [...new Set(bloques.map(b => b.medicoId))];
  const ausencias = await prisma.ausencia.findMany({ where: { medicoId: { in: medicoIds } } });

  const enAusencia = (medicoId, fechaBloque) => ausencias.some(a =>
    a.medicoId === medicoId && fechaBloque >= a.fechaDesde && fechaBloque <= a.fechaHasta
  );

  // Reservas reales ya tomadas para estos médicos/fechas — cada hora exacta solo puede
  // tener una reserva por médico (misma red de seguridad que el @@unique de la BD),
  // independiente del cupo agregado por modalidad.
  const fechas = [...new Set(bloques.map(b => b.fecha.getTime()))].map(t => new Date(t));
  const reservasExistentes = await prisma.reserva.findMany({
    where: { medicoId: { in: medicoIds }, fecha: { in: fechas }, estado: { not: 'cancelada' } },
    select: { medicoId: true, fecha: true, hora: true },
  });
  const claveHora = (medicoId, fecha, hora) => `${medicoId}|${fecha}|${hora}`;
  const horasOcupadas = new Set(
    reservasExistentes.map(r => claveHora(r.medicoId, r.fecha.toISOString().slice(0, 10), r.hora))
  );

  const extras = await prisma.reserva.groupBy({
    by: ['planificacionId'],
    where: { planificacionId: { in: bloques.map(b => b.id) }, fichajeExtra: true, estado: { not: 'cancelada' } },
    _count: { _all: true },
  });
  const extrasPorBloque = new Map(extras.map(e => [e.planificacionId, e._count._all]));

  return bloques
    .filter(b => !enAusencia(b.medicoId, b.fecha))
    .map(b => {
      const fechaStr = b.fecha.toISOString().slice(0, 10);
      const horas = generarHoras(b.horaInicio, b.horaFin, b.duracionCitaMinutos);
      const cuposExtra = Math.max(0, (b.fichajeCuposExtra ?? 0) - (extrasPorBloque.get(b.id) ?? 0));
      return {
        pln_id: b.id,
        pln_fecha: fechaStr,
        pln_medico_id: b.medicoId,
        pln_medico_nombre: `Dr. ${b.medico.apellidoPaterno}, ${b.medico.nombre}`,
        pln_consultorio_id: b.consultorioId,
        pln_consultorio_nombre: b.consultorio.nombre,
        pln_especialidad_id: b.especialidadId,
        pln_especialidad_nombre: b.especialidad.nombre,
        pln_duracion_cita_minutos: b.duracionCitaMinutos,
        pln_cupos_presenciales_disponibles: b.cuposPresenciales - b.cuposPresencialesOcupados,
        pln_cupos_virtuales_disponibles: b.cuposVirtuales - b.cuposVirtualesOcupados,
        pln_cupos_extra: cuposExtra,
        pln_horas: horas,
        pln_horas_ocupadas: horas.filter(h => horasOcupadas.has(claveHora(b.medicoId, fechaStr, h))),
      };
    })
    .filter(b => b.pln_cupos_presenciales_disponibles > 0 || b.pln_cupos_virtuales_disponibles > 0 || b.pln_cupos_extra > 0);
}

/**
 * Reserva atómicamente un cupo de `modalidad` en el bloque `planificacionId`
 * (mismo patrón `updateMany`+conteo ya usado en Ambulancias/Quirúrgico/Farmacia)
 * y devuelve el bloque actualizado. Lanza 409 si no queda cupo.
 */
async function reservarCupo(tx, planificacionId, modalidad) {
  const campoCupo = modalidad === 'virtual' ? 'cuposVirtuales' : 'cuposPresenciales';
  const campoOcupado = modalidad === 'virtual' ? 'cuposVirtualesOcupados' : 'cuposPresencialesOcupados';

  const bloque = await tx.planificacionMedica.findUnique({ where: { id: planificacionId } });
  if (!bloque || bloque.estado !== 'activo') {
    throw new ApiError(404, 'planificacion_no_encontrada', 'El bloque de planificación no existe o no está activo');
  }

  const reserva = await tx.planificacionMedica.updateMany({
    where: { id: planificacionId, estado: 'activo', [campoOcupado]: { lt: bloque[campoCupo] } },
    data: { [campoOcupado]: { increment: 1 } },
  });
  if (reserva.count === 0) {
    throw new ApiError(409, 'sin_cupos_modalidad', `No quedan cupos ${modalidad === 'virtual' ? 'virtuales' : 'presenciales'} en este bloque`);
  }
  return bloque;
}

/** Libera un cupo previamente reservado (al cancelar una reserva ligada a un bloque). */
async function liberarCupo(tx, planificacionId, modalidad) {
  const campoOcupado = modalidad === 'virtual' ? 'cuposVirtualesOcupados' : 'cuposPresencialesOcupados';
  await tx.planificacionMedica.updateMany({
    where: { id: planificacionId, [campoOcupado]: { gt: 0 } },
    data: { [campoOcupado]: { decrement: 1 } },
  });
}

function mapPlanificacion(p) {
  return {
    pln_id: p.id,
    pln_establecimiento_id: p.establecimientoId,
    pln_especialidad_id: p.especialidadId,
    pln_consultorio_id: p.consultorioId,
    pln_medico_id: p.medicoId,
    pln_fecha: p.fecha.toISOString().slice(0, 10),
    pln_hora_inicio: p.horaInicio,
    pln_hora_fin: p.horaFin,
    pln_duracion_cita_minutos: p.duracionCitaMinutos,
    pln_cupos_presenciales: p.cuposPresenciales,
    pln_cupos_presenciales_ocupados: p.cuposPresencialesOcupados,
    pln_cupos_virtuales: p.cuposVirtuales,
    pln_cupos_virtuales_ocupados: p.cuposVirtualesOcupados,
    pln_cupos_extra: p.fichajeCuposExtra ?? 0,
    pln_estado: p.estado,
    pln_creado_en: p.creadoEn.toISOString(),
  };
}

module.exports = {
  listar,
  crear,
  actualizar,
  cambiarEstado,
  obtenerDisponibilidad,
  reservarCupo,
  liberarCupo,
  generarHoras,
  horaAMinutos,
  turnoDeHora,
  mapPlanificacion,
};
