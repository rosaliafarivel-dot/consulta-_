const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');

function filtroProfesional(req) {
  return req.usuario.rolCodigo === 'medico' ? { medico: { is: { usuarioId: Number(req.usuario.id) } } } : {};
}

function limitarFicha(recurso) {
  return asyncHandler(async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    const parametros = {
      personas: { personaId: req.path.slice(1) },
      'notas-consulta': { personaId: req.query.pacienteId, id: req.query.reservaId },
      fichas: { personaId: req.query.personaId },
      odontologia: { personaId: req.query.personaId },
      vacunacion: req.path === '/aplicaciones' ? { persona: { is: { numeroDocumento: req.query.ci } } } : null,
    };
    const entrada = parametros[recurso];
    if (!entrada) return next();
    const where = {};
    for (const campo of ['personaId', 'id']) {
      if (entrada[campo] == null) continue;
      const valor = Number(entrada[campo]);
      if (!Number.isSafeInteger(valor) || valor <= 0) throw new ApiError(400, 'registro_invalido', 'Identificador inválido.');
      where[campo] = valor;
    }
    if (entrada.persona && typeof req.query.ci === 'string' && req.query.ci.trim()) where.persona = entrada.persona;
    if (!Object.keys(where).length) throw new ApiError(400, 'paciente_requerido', 'Seleccione un paciente de la cola.');
    const reserva = await prisma.reserva.findFirst({
      where: {
        ...where, sedeId: req.fichajeSedeId,
        ...(req.fichajeSeccion === 'consultorios' && filtroProfesional(req)),
        estado: { not: 'cancelada' },
      },
      select: { id: true },
    });
    if (!reserva) throw new ApiError(404, 'reserva_no_encontrada', 'El paciente no pertenece a su cola de Fichaje.');
    next();
  });
}

const prepararOrden = asyncHandler(async (req, res, next) => {
  if (req.method !== 'POST') return next();
  const id = Number(req.body?.fichajeReservaId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, 'reserva_requerida', 'Abra una atención de Fichaje antes de emitir una orden.');
  }
  const reserva = await prisma.reserva.findFirst({
    where: {
      id, sedeId: req.fichajeSedeId, fichajeEstado: { in: ['EN_CONSULTA', 'FINALIZADA'] },
      ...filtroProfesional(req),
    },
    include: {
      persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true } },
      medico: { select: { id: true } },
    },
  });
  if (!reserva) throw new ApiError(404, 'reserva_no_encontrada', 'La atención no está disponible.');
  const autor = await prisma.usuario.findUnique({ where: { id: Number(req.usuario.id) }, select: { nombre: true, apellido: true } });
  if (!autor) throw new ApiError(403, 'usuario_no_valido', 'La sesión no tiene un usuario institucional activo.');
  const paciente = [reserva.persona.nombres, reserva.persona.primerApellido, reserva.persona.segundoApellido].filter(Boolean).join(' ');
  const profesional = `${autor.nombre} ${autor.apellido}`;
  req.fichajeReserva = reserva;
  Object.assign(req.body, {
    prs_paciente_id: reserva.personaId, prs_paciente_nombre: paciente, prs_medico_nombre: profesional,
    itc_paciente_id: reserva.personaId, itc_paciente_nombre: paciente, itc_medico_solicitante: profesional,
    itc_reserva_id: reserva.id,
    paciente, ci: reserva.persona.numeroDocumento, medicoId: reserva.medico.id, medicoSolicitante: profesional,
  });
  next();
});

module.exports = { prepararOrden, limitarFicha };
