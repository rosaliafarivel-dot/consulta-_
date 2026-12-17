const { Router } = require('express');
const { z } = require('zod');
const prisma = require('../../config/prisma-client');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const reservas = require('../reservas/reservas.service');
const { generarHoras } = require('../planificaciones/planificaciones.service');
const { permiso } = require('./fichaje.acceso');
const { notificar } = require('./fichaje.socket');

const router = Router();
const identificador = z.number().int().positive().safe();
const solicitud = z.object({
  personaId: identificador, planificacionId: identificador,
  hora: z.string().regex(/^\d{2}:\d{2}$/), motivo: z.string().trim().min(3).max(400),
  referenciaInterconsultaId: identificador.optional(),
}).strict();

function datos(esquema, entrada) {
  const resultado = esquema.safeParse(entrada);
  if (!resultado.success) throw new ApiError(400, 'datos_invalidos', 'Revise los datos del cupo extraordinario.');
  return resultado.data;
}

const detalle = {
  id: true, hora: true, estado: true, motivo: true, reservaId: true, referenciaInterconsultaId: true,
  persona: { select: { nombres: true, primerApellido: true } },
  planificacion: { select: { fecha: true, medico: { select: { nombre: true, apellidoPaterno: true } } } },
};

for (const seccion of ['turnos', 'horarios']) {
  router.get(`/${seccion}/extra`, permiso(seccion), asyncHandler(async (req, res) => {
    const data = await prisma.fichajeSolicitudExtra.findMany({
      where: { sedeId: req.fichajeSedeId, ...(seccion === 'turnos' && { solicitadoPorId: Number(req.usuario.id) }) },
      select: detalle, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], take: 100,
    });
    res.json({ data });
  }));
}

router.post('/turnos/extra', permiso('turnos'), asyncHandler(async (req, res) => {
  const entrada = datos(solicitud, req.body);
  try {
    const data = await prisma.$transaction(async tx => {
      await reservas.personaConDerechos({ personaId: entrada.personaId }, tx);
      const bloque = await tx.planificacionMedica.findUnique({
        where: { id: entrada.planificacionId }, include: { especialidad: true },
      });
      if (!bloque || bloque.estado !== 'activo' || bloque.fichajeCuposExtra < 1 ||
          bloque.fecha.toISOString().slice(0, 10) < new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date()) ||
          !generarHoras(bloque.horaInicio, bloque.horaFin, bloque.duracionCitaMinutos).includes(entrada.hora)) {
        throw new ApiError(409, 'sin_cupo_extra', 'El bloque seleccionado no admite esa solicitud.');
      }
      const referenciaInterconsultaId = await reservas.validarHojaReferencia(
        tx, entrada.referenciaInterconsultaId, entrada.personaId, bloque.especialidad
      );
      return tx.fichajeSolicitudExtra.create({
        data: {
          ...entrada, referenciaInterconsultaId,
          sedeId: req.fichajeSedeId, solicitadoPorId: Number(req.usuario.id),
        },
        select: { id: true },
      });
    });
    notificar(req.fichajeSedeId, 'turnos', 'horarios');
    res.status(201).json({ data });
  } catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, 'solicitud_duplicada', 'Ya existe una solicitud pendiente para este paciente y bloque.');
    throw error;
  }
}));

router.patch('/horarios/extra/:id', permiso('horarios'), asyncHandler(async (req, res) => {
  const id = datos(identificador, Number(req.params.id));
  const autorizar = datos(z.boolean(), req.body?.autorizar);
  const data = await prisma.$transaction(async tx => {
    const actual = await tx.fichajeSolicitudExtra.findUnique({ where: { id } });
    if (!actual) throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud no existe en esta sede.');
    const estado = autorizar ? 'AUTORIZADA' : 'RECHAZADA';
    const cambio = await tx.fichajeSolicitudExtra.updateMany({
      where: { id, estado: 'PENDIENTE' },
      data: { estado, resueltoPorId: Number(req.usuario.id), resueltoEn: new Date() },
    });
    if (!cambio.count) throw new ApiError(409, 'solicitud_resuelta', 'La solicitud ya fue resuelta.');
    if (autorizar) {
      const reserva = await reservas.crear({
        personaId: actual.personaId, planificacionId: actual.planificacionId, hora: actual.hora,
        modalidad: 'presencial', observaciones: actual.motivo,
        referenciaInterconsultaId: actual.referenciaInterconsultaId,
      }, { transaccion: tx, cupoExtra: true, solicitudExtraId: actual.id });
      await tx.fichajeSolicitudExtra.update({ where: { id }, data: { reservaId: reserva.rsr_id } });
    }
    return tx.fichajeSolicitudExtra.findUnique({ where: { id }, select: detalle });
  });
  notificar(req.fichajeSedeId, 'turnos', 'horarios', 'signos-vitales');
  res.json({ data });
}));

router.put('/horarios/planificacion/:id/cupos-extra', permiso('horarios'), asyncHandler(async (req, res) => {
  const id = datos(identificador, Number(req.params.id));
  const limite = datos(z.number().int().min(0).safe(), req.body?.limite);
  const data = await prisma.$transaction(async tx => {
    const plan = await tx.planificacionMedica.update({ where: { id }, data: { fichajeCuposExtra: limite } });
    const ocupados = await tx.reserva.count({ where: { planificacionId: id, fichajeExtra: true, estado: { not: 'cancelada' } } });
    const horas = generarHoras(plan.horaInicio, plan.horaFin, plan.duracionCitaMinutos).length;
    if (limite < ocupados || (limite > 0 && limite + plan.cuposPresenciales + plan.cuposVirtuales > horas)) {
      throw new ApiError(409, 'limite_invalido', 'El límite debe cubrir los cupos ocupados y caber en las horas del bloque.');
    }
    return { limite };
  });
  notificar(req.fichajeSedeId, 'turnos', 'horarios');
  res.json({ data });
}));

module.exports = router;
