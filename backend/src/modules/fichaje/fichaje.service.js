const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const SIGNOS = 'ESPERA_SIGNOS';
const CONSULTORIO = 'ESPERA_CONSULTORIO';
const EN_CONSULTA = 'EN_CONSULTA';
const FINALIZADA = 'FINALIZADA';
const ESTADOS_RESERVA = ['confirmada', 'atendida'];

const seleccionCola = {
  id: true,
  personaId: true,
  especialidadId: true,
  medicoId: true,
  consultorioId: true,
  fecha: true,
  hora: true,
  estado: true,
  fichajeEstado: true,
  fichajeExtra: true,
  persona: {
    select: {
      nombres: true,
      primerApellido: true,
      segundoApellido: true,
      numeroDocumento: true,
      complemento: true,
      matricula: true,
    },
  },
  medico: { select: { id: true, nombre: true, apellidoPaterno: true } },
  especialidad: { select: { id: true, nombre: true, codigo: true } },
  consultorio: { select: { id: true, nombre: true, activo: true } },
};

function hoy() {
  const partes = new Intl.DateTimeFormat('en', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts();
  const campos = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return new Date(`${campos.year}-${campos.month}-${campos.day}T00:00:00.000Z`);
}

function filtroMedico(usuario) {
  return usuario?.rolCodigo === 'medico' ? { medico: { is: { usuarioId: Number(usuario.id) } } } : {};
}

function filtroCola(seccion, sedeId, usuario) {
  return {
    sedeId,
    estado: { in: ESTADOS_RESERVA },
    ...(seccion === 'signos-vitales'
      ? {
          fecha: hoy(),
          OR: [{ fichajeEstado: null }, { fichajeEstado: SIGNOS }, { fichajeEstado: CONSULTORIO }],
        }
      : {
          ...filtroMedico(usuario),
          OR: [
            { fecha: hoy(), fichajeEstado: { in: [CONSULTORIO, FINALIZADA] } },
            { fichajeEstado: EN_CONSULTA },
          ],
        }),
  };
}

async function cola(seccion, sedeId, usuario) {
  return prisma.reserva.findMany({
    where: filtroCola(seccion, sedeId, usuario),
    orderBy: [{ hora: 'asc' }, { id: 'asc' }],
    select: seleccionCola,
  });
}

async function obtenerReserva(tx, { id, seccion, sedeId, usuario }) {
  const reserva = await tx.reserva.findFirst({
    where: { id, ...filtroCola(seccion, sedeId, usuario) },
    select: {
      id: true,
      personaId: true,
      fichajeEstado: true,
      consultorio: { select: { id: true, nombre: true, activo: true } },
    },
  });
  if (!reserva) {
    throw new ApiError(404, 'reserva_no_encontrada', 'El turno no está disponible en esta cola.');
  }
  return reserva;
}

async function actualizar(tx, reserva, contexto, estados, data) {
  if (!estados.includes(reserva.fichajeEstado)) {
    throw new ApiError(409, 'transicion_invalida', 'Actualice la cola. El turno ya cambió de estado.');
  }
  const resultado = await tx.reserva.updateMany({
    where: {
      id: reserva.id,
      ...filtroCola(contexto.seccion, contexto.sedeId, contexto.usuario),
      fichajeEstado: reserva.fichajeEstado,
    },
    data,
  });
  if (resultado.count !== 1) {
    throw new ApiError(409, 'transicion_invalida', 'Actualice la cola. El turno ya cambió de estado.');
  }
}

async function llamar(contexto) {
  const signos = contexto.seccion === 'signos-vitales';
  return prisma.$transaction(async (tx) => {
    const reserva = await obtenerReserva(tx, contexto);
    const fichajeEstado = signos ? SIGNOS : CONSULTORIO;
    await actualizar(tx, reserva, contexto, signos ? [null, SIGNOS] : [CONSULTORIO], { fichajeEstado });
    return tx.fichajeLlamado.create({
      data: {
        sedeId: contexto.sedeId,
        reservaId: reserva.id,
        usuarioId: Number(contexto.usuario.id),
        destino: signos ? 'Signos vitales' : reserva.consultorio.nombre,
      },
      select: { id: true },
    });
  });
}

async function iniciar(contexto) {
  try {
    return await prisma.$transaction(async (tx) => {
      const reserva = await obtenerReserva(tx, contexto);
      if (!reserva.consultorio.activo) {
        throw new ApiError(409, 'consultorio_inactivo', 'El consultorio asignado está inactivo.');
      }
      if (reserva.fichajeEstado === EN_CONSULTA) return;
      await actualizar(tx, reserva, contexto, [CONSULTORIO], { fichajeEstado: EN_CONSULTA });
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new ApiError(409, 'consultorio_ocupado', 'Finalice la atención en curso para liberar el consultorio.');
    }
    throw err;
  }
}

async function ocupacion(sedeId) {
  const activos = await prisma.reserva.findMany({
    where: { sedeId, fichajeEstado: EN_CONSULTA },
    select: {
      id: true,
      consultorioId: true,
      medico: { select: { nombre: true, apellidoPaterno: true } },
      persona: { select: { nombres: true, primerApellido: true } },
    },
  });
  return activos.map((r) => ({
    reservaId: r.id,
    consultorioId: r.consultorioId,
    profesional: `${r.medico.nombre} ${r.medico.apellidoPaterno}`,
    paciente: `${r.persona.nombres} ${r.persona.primerApellido}`,
  }));
}

async function liberarConsultorio({ id: consultorioId, sedeId }) {
  const resultado = await prisma.reserva.updateMany({
    where: { sedeId, consultorioId, fichajeEstado: EN_CONSULTA },
    data: { fichajeEstado: CONSULTORIO },
  });
  if (!resultado.count) {
    throw new ApiError(404, 'consultorio_sin_atencion', 'El consultorio no tiene una atención en curso para liberar.');
  }
  return { consultorioId, liberados: resultado.count };
}

async function tablero(sedeId) {
  const ahora = new Date();
  const desde = new Date(hoy().getTime() + 4 * 3600000);
  const [sede, llamados] = await Promise.all([
    prisma.establecimiento.findUnique({ where: { id: sedeId }, select: { nombre: true } }),
    prisma.fichajeLlamado.findMany({
      where: { sedeId, creadoEn: { gte: desde, lte: ahora } },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      take: 8,
      select: { id: true, reservaId: true, destino: true, creadoEn: true },
    }),
  ]);
  return { sede: sede?.nombre ?? '', llamados };
}

module.exports = {
  SIGNOS,
  CONSULTORIO,
  EN_CONSULTA,
  FINALIZADA,
  cola,
  llamar,
  iniciar,
  ocupacion,
  liberarConsultorio,
  tablero,
};
