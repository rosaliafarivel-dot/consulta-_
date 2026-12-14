import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const [solicitudes, tiposPermiso, saldos] = await Promise.all([
    prisma.vacacion.findMany({
      where: { idRegional },
      include: { empleado: true, tipoPermiso: true },
      orderBy: { creadoEn: 'desc' },
    }),
    prisma.tipoPermiso.findMany({ where: { activo: true }, orderBy: { id: 'asc' } }),
    prisma.saldoVacacion.findMany({
      where: { empleado: { idRegional } },
      include: { empleado: true },
      orderBy: [{ anio: 'desc' }],
    }),
  ]);
  const anioActual = new Date().getFullYear();
  const saldosAnulados = saldos.filter(
    (s) =>
      (s.estadoGestion || '').toLowerCase().includes('anulad') ||
      Number(s.diasAnulados || 0) > 0 ||
      s.anio <= anioActual - 2
  );
  res.json({ solicitudes, tiposPermiso, saldos, saldosAnulados });
});

router.post('/', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const { idEmpleado, idTipoPermiso, tipoSolicitud, fechaInicio, fechaFin, diasSolicitados, motivo, turnoMedioDia } = req.body;

  if (!idEmpleado || !fechaInicio || !fechaFin || !diasSolicitados) {
    res.status(400).json({ error: 'Empleado, fechas y días solicitados son obligatorios.' });
    return;
  }

  const diasNum = Number(diasSolicitados);
  if (isNaN(diasNum) || diasNum <= 0) {
    res.status(400).json({ error: 'La cantidad de días solicitados debe ser mayor a 0.' });
    return;
  }

  const saldos = await prisma.saldoVacacion.findMany({ where: { idEmpleado: Number(idEmpleado) } });
  const anioActual = new Date().getFullYear();
  let disponibleTotal = 0;
  for (const s of saldos) {
    const esAnulada =
      (s.estadoGestion || '').toLowerCase().includes('anulad') ||
      Number(s.diasAnulados || 0) > 0 ||
      s.anio <= anioActual - 2;
    if (!esAnulada) {
      disponibleTotal += Math.max(0, Number(s.diasAsignados || 0) - Number(s.diasUsados || 0));
    }
  }
  disponibleTotal = Math.round(disponibleTotal * 10) / 10;

  if (diasNum > disponibleTotal) {
    res.status(400).json({
      error: `Saldo insuficiente: el funcionario solo tiene ${disponibleTotal} día(s) disponibles y se solicitaron ${diasNum}.`,
    });
    return;
  }

  const turnoTxt = diasNum === 0.5 && turnoMedioDia ? `[Medio día: ${String(turnoMedioDia).trim()}]` : '';
  const motivoFinal = [turnoTxt, motivo ? String(motivo).trim() : ''].filter(Boolean).join(' ') || null;

  const vac = await prisma.vacacion.create({
    data: {
      idEmpleado: Number(idEmpleado),
      idRegional,
      idTipoPermiso: idTipoPermiso ? Number(idTipoPermiso) : null,
      tipoSolicitud: tipoSolicitud || 'vacacion',
      fechaInicio: new Date(fechaInicio),
      fechaFin: new Date(fechaFin),
      diasSolicitados: diasNum,
      motivo: motivoFinal,
      estado: 'pendiente',
    },
    include: { empleado: true, tipoPermiso: true },
  });

  await registrarAuditoria(req.user!.id, idRegional, 'SOLICITAR_VACACION', 'vacaciones', `Solicitud de ${vac.diasSolicitados} día(s)`);
  res.status(201).json(vac);
});

router.patch('/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { estado, observacion } = req.body;
  if (!['visto_digital', 'aprobada', 'rechazada'].includes(estado)) {
    res.status(400).json({ error: 'Estado inválido' });
    return;
  }

  const vac = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const actual = await tx.vacacion.findUnique({ where: { id } });
    if (!actual) throw new Error('Solicitud no encontrada');

    const updated = await tx.vacacion.update({
      where: { id },
      data: {
        estado,
        observacion: observacion ?? actual.observacion,
        aprobadoPor: estado === 'aprobada' ? req.user!.id : actual.aprobadoPor,
      },
      include: { empleado: true, tipoPermiso: true },
    });

    if (estado === 'aprobada' && actual.estado !== 'aprobada') {
      const anio = new Date(actual.fechaInicio).getFullYear();
      const saldo = await tx.saldoVacacion.findUnique({
        where: { idEmpleado_anio: { idEmpleado: actual.idEmpleado, anio } },
      });
      if (saldo) {
        const anterior = Number(saldo.diasAsignados) - Number(saldo.diasUsados) - Number(saldo.diasAnulados);
        const nuevo = Math.max(0, anterior - Number(actual.diasSolicitados));
        await tx.saldoVacacion.update({
          where: { id: saldo.id },
          data: { diasUsados: Number(saldo.diasUsados) + Number(actual.diasSolicitados) },
        });
        await tx.vacacionMovimiento.create({
          data: {
            idEmpleado: actual.idEmpleado,
            tipoMovimiento: 'CONSUMO',
            dias: actual.diasSolicitados,
            saldoAnterior: anterior,
            saldoNuevo: nuevo,
            motivo: `Aprobación solicitud #${actual.id}`,
            idUsuario: req.user!.id,
          },
        });
      }
    }

    return updated;
  });

  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, estado.toUpperCase(), 'vacaciones', `Solicitud #${id} ${estado}`);
  res.json(vac);
});

router.post('/saldos/ajustar', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const { idEmpleado, anio, diasAsignados, estadoGestion } = req.body;
  const saldo = await prisma.saldoVacacion.upsert({
    where: { idEmpleado_anio: { idEmpleado: Number(idEmpleado), anio: Number(anio) } },
    update: { diasAsignados: Number(diasAsignados), estadoGestion: estadoGestion || 'Vigente' },
    create: {
      idEmpleado: Number(idEmpleado),
      anio: Number(anio),
      diasAsignados: Number(diasAsignados),
      diasUsados: 0,
      diasAnulados: 0,
      estadoGestion: estadoGestion || 'Vigente',
    },
  });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'AJUSTAR_SALDO', 'saldos_vacaciones', `Ajuste saldo emp ${idEmpleado} gestión ${anio}`);
  res.json(saldo);
});

export default router;
