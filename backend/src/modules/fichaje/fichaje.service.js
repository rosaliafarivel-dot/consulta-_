const { Prisma } = require('.prisma/integra-app-client');
const { z } = require('zod');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const notas = require('../notas-consulta/notas-consulta.service');

const SIGNOS = 'ESPERA_SIGNOS';
const CONSULTORIO = 'ESPERA_CONSULTORIO';
const EN_CONSULTA = 'EN_CONSULTA';
const FINALIZADA = 'FINALIZADA';


const seleccionCola = {
  id: true, personaId: true, fecha: true, hora: true, fichajeEstado: true, especialidadId: true,
  persona: { select: { nombres: true, primerApellido: true, segundoApellido: true } },
  medico: { select: { nombre: true, apellidoPaterno: true } },
  especialidad: { select: { nombre: true, codigo: true } },
  consultorio: { select: { nombre: true } },
};

const texto = z.string().trim().max(10000).nullish();
const vital = z.number().finite().positive().nullish();
const esquemaSignos = z.object({
  peso: vital, talla: vital, perimetroCefalico: vital, temperatura: vital,
  saturacion: z.number().finite().min(0).max(100).nullish(),
  frecuenciaCardiaca: vital, frecuenciaRespiratoria: vital,
  glucemia: vital,
  presionArterial: z.string().regex(/^\d{2,3}\/\d{2,3}$/).nullish(),
  riesgo: z.enum(['BAJO', 'MEDIO', 'ALTO']).nullish(),
  observaciones: texto,
}).strict().refine(datos => Object.entries(datos).some(([campo, valor]) =>
  !['riesgo', 'observaciones'].includes(campo) && valor != null), 'Registre al menos un signo vital.');

const esquemaConsulta = z.object({
  subjetivo: texto, objetivo: texto, analisis: texto, plan: texto, indicaciones: texto,
  diagnosticoId: z.number().int().positive().nullish(),
  diagnosticoTipo: z.enum(['definitivo', 'presuntivo']).nullish(),
}).strict();

function validar(esquema, datos) {
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) throw new ApiError(400, 'datos_invalidos', resultado.error.issues[0].message);
  return resultado.data;
}

function hoy() {
  const partes = new Intl.DateTimeFormat('en', {
    timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const campos = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return new Date(`${campos.year}-${campos.month}-${campos.day}T00:00:00.000Z`);
}

// La recepción reutiliza el turno confirmado. La condición de escritura evita
// que dos ventanillas ingresen la misma ficha o que se atienda una cita movida.
async function registrarLlegada({ id, sedeId }) {
  const fecha = hoy();
  const reserva = await prisma.reserva.findFirst({
    where: { id, sedeId },
    select: { fecha: true, modalidad: true, hora: true, planificacionId: true, estado: true, fichajeEstado: true },
  });
  if (!reserva) throw new ApiError(404, 'reserva_no_encontrada', 'La reserva no existe en esta sede.');
  if (reserva.fecha.getTime() !== fecha.getTime()) {
    throw new ApiError(409, 'fecha_invalida', 'La llegada solo se registra el día de la cita.');
  }
  if (reserva.estado !== 'confirmada' || reserva.fichajeEstado !== null) {
    throw new ApiError(409, 'reserva_no_disponible', 'Se requiere una reserva confirmada y sin ingreso previo.');
  }
  const { modalidad, hora, planificacionId } = reserva;
  const fichajeEstado = modalidad === 'virtual' ? CONSULTORIO : SIGNOS;
  const cambio = await prisma.reserva.updateMany({
    where: { id, sedeId, fecha, hora, planificacionId, modalidad, estado: 'confirmada', fichajeEstado: null },
    data: { fichajeEstado },
  });
  if (cambio.count !== 1) throw new ApiError(409, 'reserva_modificada', 'La reserva cambió. Actualice la agenda.');
  return { id, fichajeEstado };
}

function filtroMedico(usuario) {
  return usuario.rolCodigo === 'medico' ? { medico: { is: { usuarioId: Number(usuario.id) } } } : {};
}

function filtroCola(seccion, sedeId, usuario) {
  return {
    sedeId,
    ...(seccion === 'signos-vitales'
      ? { fecha: hoy(), estado: 'confirmada', modalidad: 'presencial', fichajeEstado: SIGNOS }
      : { ...filtroMedico(usuario), OR: [
        { fecha: hoy(), estado: 'confirmada', fichajeEstado: CONSULTORIO },
        { fecha: hoy(), estado: 'atendida', fichajeEstado: FINALIZADA },
        { estado: 'confirmada', fichajeEstado: EN_CONSULTA },
      ] }),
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
      id: true, personaId: true, fichajeEstado: true, fichajeBorrador: true,
      consultorio: { select: { id: true, nombre: true, activo: true } },
    },
  });
  if (!reserva) throw new ApiError(404, 'reserva_no_encontrada', 'El turno no está disponible en esta cola.');
  return reserva;
}

async function actualizar(tx, reserva, contexto, estados, data) {
  if (!estados.includes(reserva.fichajeEstado)) {
    throw new ApiError(409, 'transicion_invalida', 'Actualice la cola. El turno ya cambió de estado.');
  }
  const resultado = await tx.reserva.updateMany({
    where: { id: reserva.id, ...filtroCola(contexto.seccion, contexto.sedeId, contexto.usuario), fichajeEstado: reserva.fichajeEstado },
    data,
  });
  if (resultado.count !== 1) {
    throw new ApiError(409, 'transicion_invalida', 'Actualice la cola. El turno ya cambió de estado.');
  }
}

async function llamar(contexto) {
  const signos = contexto.seccion === 'signos-vitales';
  return prisma.$transaction(async tx => {
    const reserva = await obtenerReserva(tx, contexto);
    const fichajeEstado = signos ? SIGNOS : CONSULTORIO;
    await actualizar(tx, reserva, contexto, signos ? [SIGNOS] : [CONSULTORIO], { fichajeEstado });
    return tx.fichajeLlamado.create({
      data: {
        sedeId: contexto.sedeId, reservaId: reserva.id, usuarioId: Number(contexto.usuario.id),
        destino: signos ? 'Signos vitales' : reserva.consultorio.nombre,
      },
      select: { id: true },
    });
  });
}

async function iniciar(contexto) {
  try {
    return await prisma.$transaction(async tx => {
      const reserva = await obtenerReserva(tx, contexto);
      if (!reserva.consultorio.activo) throw new ApiError(409, 'consultorio_inactivo', 'El consultorio asignado está inactivo.');
      await actualizar(tx, reserva, contexto, [CONSULTORIO], { fichajeEstado: EN_CONSULTA });
    });
  } catch (err) {
    if (err.code === 'P2002') throw new ApiError(409, 'consultorio_ocupado', 'Finalice la atención en curso para liberar el consultorio.');
    throw err;
  }
}

async function ocupacion(sedeId) {
  const activos = await prisma.reserva.findMany({
    where: { sedeId, fichajeEstado: EN_CONSULTA },
    select: { consultorioId: true, medico: { select: { nombre: true, apellidoPaterno: true } } },
  });
  return activos.map(r => ({ consultorioId: r.consultorioId, profesional: `${r.medico.nombre} ${r.medico.apellidoPaterno}` }));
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

async function guardarSignos(contexto, entrada) {
  const { riesgo, glucemia, observaciones, ...datos } = validar(esquemaSignos, entrada);
  return prisma.$transaction(async tx => {
    const reserva = await obtenerReserva(tx, contexto);
    await actualizar(tx, reserva, contexto, [SIGNOS], { fichajeEstado: CONSULTORIO });
    return notas.crear({ ...datos, objetivo: observaciones, pacienteId: reserva.personaId, reservaId: reserva.id }, tx, {
      fichajeUsuarioId: Number(contexto.usuario.id), fichajeRiesgo: riesgo, fichajeGlucemia: glucemia,
    });
  });
}

async function obtenerBorrador(contexto) {
  const reserva = await obtenerReserva(prisma, contexto);
  return reserva.fichajeEstado === EN_CONSULTA ? reserva.fichajeBorrador : null;
}

async function guardarConsulta(contexto, entrada, borrador) {
  const datos = validar(esquemaConsulta, entrada);
  if (!borrador && (!datos.subjetivo || (!datos.analisis && !datos.diagnosticoId))) {
    throw new ApiError(400, 'consulta_incompleta', 'Indique el motivo de consulta y un diagnóstico o análisis.');
  }
  return prisma.$transaction(async tx => {
    const reserva = await obtenerReserva(tx, contexto);
    if (borrador) {
      await actualizar(tx, reserva, contexto, [EN_CONSULTA], { fichajeBorrador: datos });
      return null;
    }
    await actualizar(tx, reserva, contexto, [EN_CONSULTA], {
      fichajeEstado: FINALIZADA, estado: 'atendida', fichajeBorrador: Prisma.DbNull,
    });
    return notas.crear({ ...datos, pacienteId: reserva.personaId, reservaId: reserva.id }, tx, {
      fichajeUsuarioId: Number(contexto.usuario.id),
    });
  });
}

async function llamarDesdeConsultaExterna({ id, sedeId, usuario }, body = {}) {
  const reserva = await prisma.reserva.findFirst({
    where: { id, sedeId },
    select: {
      id: true,
      consultorio: { select: { nombre: true } },
    },
  });
  if (!reserva) {
    throw new ApiError(404, 'reserva_no_encontrada', 'La reserva no existe en esta sede.');
  }
  const destinoRaw = typeof body?.destino === 'string' ? body.destino.trim() : '';
  const destino = (destinoRaw || reserva.consultorio?.nombre || 'Consulta Externa').slice(0, 140);
  return prisma.fichajeLlamado.create({
    data: {
      sedeId,
      reservaId: reserva.id,
      usuarioId: Number(usuario.id),
      destino,
    },
    select: { id: true, reservaId: true, destino: true, creadoEn: true },
  });
}

async function tablero(sedeId) {
  const ahora = new Date();
  const desde = new Date(hoy().getTime() + 4 * 3600000);
  const [sede, llamados] = await Promise.all([
    prisma.establecimiento.findUnique({ where: { id: sedeId }, select: { nombre: true } }),
    prisma.fichajeLlamado.findMany({
      where: { sedeId, creadoEn: { gte: desde, lte: ahora } },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      take: 6,
      select: { id: true, reservaId: true, destino: true, creadoEn: true },
    }),
  ]);
  return { sede: sede?.nombre ?? '', llamados };
}

module.exports = {
  registrarLlegada, cola, llamar, llamarDesdeConsultaExterna, iniciar, guardarSignos, obtenerBorrador, guardarConsulta, tablero, ocupacion, liberarConsultorio,
};
