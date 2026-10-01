const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_QUIROFANO = ['disponible', 'en_uso', 'mantenimiento'];
const ESTADOS_POSTOP = ['recuperacion', 'estable', 'alta_post'];
const ESTADOS_CIRUGIA = ['programada', 'en_proceso', 'completada', 'cancelada'];

async function listarQuirofanos() {
  const registros = await prisma.quirofano.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapQuirofano);
}

/** Crea un nuevo quirófano en el catálogo. */
async function crearQuirofano({ nombre, establecimientoId, tipoCirugia, estado, activo }) {
  if (!nombre || !String(nombre).trim()) {
    throw new ApiError(400, 'nombre_requerido', 'El nombre del quirófano es obligatorio');
  }
  const estadoFinal = estado ?? 'disponible';
  if (!ESTADOS_QUIROFANO.includes(estadoFinal)) {
    throw new ApiError(400, 'estado_invalido', 'Estado operativo inválido');
  }
  const creado = await prisma.quirofano.create({
    data: {
      nombre: String(nombre).trim(),
      establecimientoId: establecimientoId ?? 1,
      tipoCirugia: tipoCirugia ?? 'Cirugía General',
      estado: estadoFinal,
      activo: activo ?? true,
    },
  });
  return mapQuirofano(creado);
}

/** Actualiza los datos de un quirófano existente. */
async function actualizarQuirofano(id, { nombre, tipoCirugia, estado, activo }) {
  const quirofano = await prisma.quirofano.findUnique({ where: { id: Number(id) } });
  if (!quirofano || quirofano.eliminado) {
    throw new ApiError(404, 'quirofano_no_encontrado', 'El quirófano no existe');
  }
  if (estado && !ESTADOS_QUIROFANO.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', 'Estado operativo inválido');
  }
  if (nombre !== undefined && !String(nombre).trim()) {
    throw new ApiError(400, 'nombre_requerido', 'El nombre del quirófano es obligatorio');
  }
  const actualizado = await prisma.quirofano.update({
    where: { id: quirofano.id },
    data: {
      nombre: nombre !== undefined ? String(nombre).trim() : quirofano.nombre,
      tipoCirugia: tipoCirugia ?? quirofano.tipoCirugia,
      estado: estado ?? quirofano.estado,
      activo: activo ?? quirofano.activo,
    },
  });
  return mapQuirofano(actualizado);
}

/** Baja lógica de un quirófano del catálogo. */
async function eliminarQuirofano(id) {
  const quirofano = await prisma.quirofano.findUnique({ where: { id: Number(id) } });
  if (!quirofano) {
    throw new ApiError(404, 'quirofano_no_encontrado', 'El quirófano no existe');
  }
  const actualizado = await prisma.quirofano.update({ where: { id: quirofano.id }, data: { eliminado: true } });
  return mapQuirofano(actualizado);
}

async function listarProgramacion() {
  const registros = await prisma.cirugia.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapCirugia);
}

function validarDatosCirugia({ paciente, ci, quirofano, cirujano, procedimiento, diagnostico, fecha, hora, tipo }) {
  if (!paciente || !String(paciente).trim()) {
    throw new ApiError(400, 'paciente_requerido', 'El paciente es obligatorio');
  }
  if (!ci || !String(ci).trim()) {
    throw new ApiError(400, 'ci_requerido', 'El CI es obligatorio');
  }
  if (!quirofano || !String(quirofano).trim()) {
    throw new ApiError(400, 'quirofano_requerido', 'El quirófano es obligatorio');
  }
  if (!cirujano || !String(cirujano).trim()) {
    throw new ApiError(400, 'cirujano_requerido', 'El cirujano es obligatorio');
  }
  if (!procedimiento || !String(procedimiento).trim()) {
    throw new ApiError(400, 'procedimiento_requerido', 'El procedimiento es obligatorio');
  }
  if (!fecha) {
    throw new ApiError(400, 'fecha_requerida', 'La fecha es obligatoria');
  }
  if (!hora || !String(hora).trim()) {
    throw new ApiError(400, 'hora_requerida', 'La hora es obligatoria');
  }
  const fechaDate = new Date(fecha);
  if (Number.isNaN(fechaDate.getTime())) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha no es válida');
  }
  return {
    paciente: String(paciente).trim(),
    ci: String(ci).trim(),
    quirofano: String(quirofano).trim(),
    cirujano: String(cirujano).trim(),
    procedimiento: String(procedimiento).trim(),
    diagnostico: diagnostico !== undefined && diagnostico !== null ? String(diagnostico).trim() : '',
    fecha: fechaDate,
    hora: String(hora).trim(),
    tipo: tipo ?? 'programada',
  };
}

/** Programa una nueva cirugía. Verifica (no bloquea) si el quirófano ya tiene otra cirugía programada el mismo día. */
async function crearCirugia(datos) {
  const limpio = validarDatosCirugia(datos);

  // Chequeo de conflicto de agenda (no de ocupación física): aviso, no bloqueo duro.
  const posibleConflicto = await prisma.cirugia.findFirst({
    where: {
      quirofano: limpio.quirofano,
      fecha: limpio.fecha,
      hora: limpio.hora,
      estado: { in: ['programada', 'en_proceso'] },
      eliminado: false,
    },
  });
  if (posibleConflicto) {
    throw new ApiError(409, 'conflicto_agenda', `El quirófano "${limpio.quirofano}" ya tiene una cirugía programada ese día y hora`);
  }

  const creada = await prisma.cirugia.create({
    data: {
      ...limpio,
      estado: 'programada',
      eliminado: false,
    },
  });
  return mapCirugia(creada);
}

/** Actualiza los datos de una cirugía programada (no permite editar una ya completada/cancelada). */
async function actualizarCirugia(id, datos) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia || cirugia.eliminado) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  if (cirugia.estado === 'completada' || cirugia.estado === 'cancelada') {
    throw new ApiError(409, 'estado_invalido', 'No se puede editar una cirugía completada o cancelada');
  }
  const limpio = validarDatosCirugia(datos);
  if (datos.estado !== undefined && !ESTADOS_CIRUGIA.includes(datos.estado)) {
    throw new ApiError(400, 'estado_invalido', 'Estado de cirugía inválido');
  }
  const actualizada = await prisma.cirugia.update({
    where: { id: cirugia.id },
    data: {
      ...limpio,
      estado: datos.estado ?? cirugia.estado,
    },
  });
  return mapCirugia(actualizada);
}

/** Baja lógica de una cirugía programada. */
async function eliminarCirugia(id) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  const actualizada = await prisma.cirugia.update({ where: { id: cirugia.id }, data: { eliminado: true } });
  return mapCirugia(actualizada);
}

/** Inicia una cirugía programada: ocupa el quirófano y pasa la cirugía a 'en_proceso'. */
async function iniciarCirugia(id) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  if (cirugia.estado !== 'programada') {
    throw new ApiError(409, 'estado_invalido', 'Solo una cirugía programada puede iniciarse');
  }
  const quirofano = await prisma.quirofano.findFirst({ where: { nombre: cirugia.quirofano } });

  const actualizada = await prisma.$transaction(async (tx) => {
    if (quirofano) {
      // Verificación y reserva atómicas del quirófano: si dos "iniciar" concurrentes
      // apuntan al mismo quirófano, solo una updateMany afecta una fila (count === 1);
      // la otra ve count === 0 y aborta antes de tocar la cirugía, evitando el doble booking.
      const reserva = await tx.quirofano.updateMany({
        where: { id: quirofano.id, estado: { not: 'en_uso' } },
        data: { estado: 'en_uso' },
      });
      if (reserva.count === 0) {
        throw new ApiError(409, 'quirofano_ocupado', `El quirófano "${quirofano.nombre}" ya está en uso por otra cirugía`);
      }
    }
    // Misma protección atómica sobre la propia cirugía (doble click / doble llamada
    // concurrente sobre el mismo registro).
    const transicion = await tx.cirugia.updateMany({
      where: { id: cirugia.id, estado: 'programada' },
      data: { estado: 'en_proceso' },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo una cirugía programada puede iniciarse');
    }
    return tx.cirugia.findUnique({ where: { id: cirugia.id } });
  });

  return mapCirugia(actualizada);
}

/** Finaliza una cirugía: libera el quirófano y crea el registro de postoperatorio. */
async function finalizarCirugia(id, { sala, horaFin }) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  if (cirugia.estado !== 'en_proceso') {
    throw new ApiError(409, 'estado_invalido', 'Solo una cirugía en proceso puede finalizarse');
  }
  const quirofano = await prisma.quirofano.findFirst({ where: { nombre: cirugia.quirofano } });
  const hora = horaFin || new Date().toTimeString().slice(0, 5);

  const operaciones = [
    prisma.cirugia.update({ where: { id: cirugia.id }, data: { estado: 'completada' } }),
    prisma.pacientePostop.create({
      data: {
        paciente: cirugia.paciente,
        ci: cirugia.ci,
        procedimiento: cirugia.procedimiento,
        cirujano: cirugia.cirujano,
        horaFin: hora,
        sala: sala || 'Recuperación',
        estado: 'recuperacion',
        horasPostop: 0,
        pa: '-',
        spo2: 0,
        fc: 0,
      },
    }),
  ];
  if (quirofano) {
    operaciones.push(prisma.quirofano.update({ where: { id: quirofano.id }, data: { estado: 'disponible' } }));
  }
  const [actualizada] = await prisma.$transaction(operaciones);
  return mapCirugia(actualizada);
}

/** Cancela una cirugía programada y libera el quirófano si llegó a reservarse. */
async function cancelarCirugia(id) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  if (cirugia.estado === 'completada' || cirugia.estado === 'cancelada') {
    throw new ApiError(409, 'estado_invalido', 'La cirugía ya no puede cancelarse');
  }
  const quirofano = await prisma.quirofano.findFirst({ where: { nombre: cirugia.quirofano } });
  const operaciones = [prisma.cirugia.update({ where: { id: cirugia.id }, data: { estado: 'cancelada' } })];
  if (quirofano && quirofano.estado === 'en_uso') {
    operaciones.push(prisma.quirofano.update({ where: { id: quirofano.id }, data: { estado: 'disponible' } }));
  }
  const [actualizada] = await prisma.$transaction(operaciones);
  return mapCirugia(actualizada);
}

/** Registra la nota operatoria (hallazgos, técnica, incidentes, anestesia, duración) de una cirugía en proceso. */
async function registrarNotaOperatoria(id, { hallazgos, tecnica, incidentes, anestesia, duracionReal }) {
  const cirugia = await prisma.cirugia.findUnique({ where: { id: Number(id) } });
  if (!cirugia) {
    throw new ApiError(404, 'cirugia_no_encontrada', 'La cirugía no existe');
  }
  if (cirugia.estado !== 'en_proceso') {
    throw new ApiError(409, 'estado_invalido', 'Solo una cirugía en proceso puede registrar su nota operatoria');
  }
  const duracionNum = duracionReal !== undefined && duracionReal !== null && duracionReal !== '' ? Number(duracionReal) : null;
  if (duracionNum !== null && !Number.isFinite(duracionNum)) {
    throw new ApiError(400, 'duracion_invalida', 'La duración real debe ser numérica');
  }
  const actualizada = await prisma.cirugia.update({
    where: { id: cirugia.id },
    data: {
      notaHallazgos: hallazgos ?? null,
      notaTecnica: tecnica ?? null,
      notaIncidentes: incidentes ?? null,
      notaAnestesia: anestesia ?? null,
      notaDuracionMin: duracionNum,
      notaRegistrada: true,
    },
  });
  return mapCirugia(actualizada);
}

async function listarPreoperatorio() {
  const registros = await prisma.checklistPreop.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapPreop);
}

/** Marca/desmarca un ítem del checklist preoperatorio de forma persistente. */
async function actualizarItemPreop(id, indice, completado) {
  const registro = await prisma.checklistPreop.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'checklist_no_encontrado', 'El checklist preoperatorio no existe');
  }
  const items = Array.isArray(registro.items) ? [...registro.items] : [];
  const i = Number(indice);
  if (!Number.isInteger(i) || i < 0 || i >= items.length) {
    throw new ApiError(400, 'item_invalido', 'El ítem del checklist no existe');
  }
  items[i] = { ...items[i], completado: !!completado };
  const actualizado = await prisma.checklistPreop.update({ where: { id: registro.id }, data: { items } });
  return mapPreop(actualizado);
}

async function listarPostoperatorio() {
  const registros = await prisma.pacientePostop.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapPostop);
}

/** Da de alta a un paciente en postoperatorio. */
async function darAltaPostoperatorio(id) {
  const paciente = await prisma.pacientePostop.findUnique({ where: { id: Number(id) } });
  if (!paciente) {
    throw new ApiError(404, 'postop_no_encontrado', 'El registro postoperatorio no existe');
  }
  if (!ESTADOS_POSTOP.includes(paciente.estado) || paciente.estado === 'alta_post') {
    throw new ApiError(409, 'estado_invalido', 'El paciente ya fue dado de alta o su estado no lo permite');
  }
  const actualizado = await prisma.pacientePostop.update({ where: { id: paciente.id }, data: { estado: 'alta_post' } });
  return mapPostop(actualizado);
}

function mapQuirofano(q) {
  return {
    qrf_id: q.id,
    qrf_nombre: q.nombre,
    qrf_establecimiento_id: q.establecimientoId,
    qrf_tipo_cirugia: q.tipoCirugia,
    qrf_estado: q.estado,
    qrf_activo: q.activo,
    eliminado: q.eliminado,
  };
}

function mapCirugia(c) {
  return {
    id: c.id,
    paciente: c.paciente,
    ci: c.ci,
    quirofano: c.quirofano,
    cirujano: c.cirujano,
    procedimiento: c.procedimiento,
    diagnostico: c.diagnostico,
    fecha: c.fecha.toISOString().slice(0, 10),
    hora: c.hora,
    tipo: c.tipo,
    estado: c.estado,
    eliminado: c.eliminado,
    notaHallazgos: c.notaHallazgos,
    notaTecnica: c.notaTecnica,
    notaIncidentes: c.notaIncidentes,
    notaAnestesia: c.notaAnestesia,
    notaDuracionMin: c.notaDuracionMin,
    notaRegistrada: c.notaRegistrada,
  };
}

function mapPreop(p) {
  return {
    id: p.id,
    paciente: p.paciente,
    ci: p.ci,
    cirugia: p.cirugia,
    fecha: p.fecha.toISOString().slice(0, 10),
    items: p.items ?? [],
  };
}

function mapPostop(p) {
  return {
    id: p.id,
    paciente: p.paciente,
    ci: p.ci,
    procedimiento: p.procedimiento,
    cirujano: p.cirujano,
    horaFin: p.horaFin,
    sala: p.sala,
    estado: p.estado,
    horasPostop: p.horasPostop,
    pa: p.pa,
    spo2: p.spo2,
    fc: p.fc,
  };
}

module.exports = {
  listarQuirofanos, listarProgramacion, listarPreoperatorio, listarPostoperatorio,
  iniciarCirugia, finalizarCirugia, cancelarCirugia,
  crearQuirofano, actualizarQuirofano, eliminarQuirofano,
  crearCirugia, actualizarCirugia, eliminarCirugia,
  actualizarItemPreop, darAltaPostoperatorio, registrarNotaOperatoria,
};
