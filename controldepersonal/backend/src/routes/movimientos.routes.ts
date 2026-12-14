import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();

function formatUsuarioNombre(u?: { nombreCompleto: string; regional?: { nombre: string } | null } | null): string {
  if (!u) return 'Sistema';
  if (u.nombreCompleto === 'Administrador Principal' && u.regional?.nombre) {
    return `Administrador ${u.regional.nombre}`;
  }
  return u.nombreCompleto;
}

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const q = String(req.query.q || '').trim();

  const where: any = {
    OR: [{ idRegionalOrigen: idRegional }, { idRegionalDestino: idRegional }],
  };
  if (q) {
    where.AND = [
      {
        OR: [
          { nroMemorandum: { contains: q, mode: 'insensitive' } },
          { regionalOrigenNombre: { contains: q, mode: 'insensitive' } },
          { regionalDestinoNombre: { contains: q, mode: 'insensitive' } },
          { empleado: { nombre: { contains: q, mode: 'insensitive' } } },
          { empleado: { apellido: { contains: q, mode: 'insensitive' } } },
          { empleado: { ci: { contains: q, mode: 'insensitive' } } },
        ],
      },
    ];
  }

  const [movimientos, empleadosActivos, regionalesDestino, regionalActiva] = await Promise.all([
    prisma.movimientoPersonal.findMany({
      where,
      include: { empleado: true },
      orderBy: [{ fechaEfectiva: 'desc' }, { id: 'desc' }],
    }),
    prisma.empleado.findMany({
      where: { idRegional, activo: true },
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
    }),
    prisma.regional.findMany({
      where: { activo: true, id: { not: idRegional } },
      orderBy: { nombre: 'asc' },
    }),
    prisma.regional.findUnique({ where: { id: idRegional } }),
  ]);

  const userIds = Array.from(new Set(movimientos.map((m) => m.idUsuarioRegistro).filter(Boolean))) as number[];
  const usuarios = userIds.length
    ? await prisma.usuario.findMany({ where: { id: { in: userIds } }, include: { regional: true } })
    : [];
  const uMap = new Map(usuarios.map((u) => [u.id, formatUsuarioNombre(u)]));

  res.json({
    regionalActivaNombre: regionalActiva?.nombre || 'Regional',
    movimientos: movimientos.map((m) => ({
      ...m,
      registradoPor: m.idUsuarioRegistro ? uMap.get(m.idUsuarioRegistro) || 'Sistema' : 'Sistema',
    })),
    empleadosActivos,
    regionalesDestino,
  });
});

router.post('/traslado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const idRegionalOrigen = req.activeRegionalId!;
  const { idEmpleado, idRegionalDestino, fechaEfectiva, nroMemorandum, motivo, nuevoCargo, nuevaUnidad } = req.body;

  if (!idEmpleado || !idRegionalDestino || !fechaEfectiva) {
    res.status(400).json({ error: 'Empleado, regional destino y fecha son obligatorios.' });
    return;
  }

  const [emp, regOrigen, regDestino] = await Promise.all([
    prisma.empleado.findUnique({ where: { id: Number(idEmpleado) } }),
    prisma.regional.findUnique({ where: { id: idRegionalOrigen } }),
    prisma.regional.findUnique({ where: { id: Number(idRegionalDestino) } }),
  ]);

  if (!emp || !regDestino) {
    res.status(404).json({ error: 'Empleado o regional destino no válidos.' });
    return;
  }

  const movimiento = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const mov = await tx.movimientoPersonal.create({
      data: {
        idEmpleado: emp.id,
        tipoMovimiento: 'TRASLADO_REGIONAL',
        idRegionalOrigen,
        regionalOrigenNombre: regOrigen?.nombre || 'Origen',
        idRegionalDestino: regDestino.id,
        regionalDestinoNombre: regDestino.nombre,
        fechaEfectiva: new Date(fechaEfectiva),
        nroMemorandum: nroMemorandum ? String(nroMemorandum).trim() : null,
        motivo: motivo ? String(motivo).trim() : 'Traslado de regional',
        nuevoCargo: nuevoCargo ? String(nuevoCargo).trim().toUpperCase() : emp.cargo,
        nuevaUnidad: nuevaUnidad ? String(nuevaUnidad).trim() : null,
        idUsuarioRegistro: req.user!.id,
      },
    });

    await tx.empleado.update({
      where: { id: emp.id },
      data: {
        idRegional: regDestino.id,
        localizacion: regDestino.nombre,
        cargo: nuevoCargo ? String(nuevoCargo).trim().toUpperCase() : emp.cargo,
      },
    });

    await tx.usuario.updateMany({
      where: { idEmpleado: emp.id },
      data: { idRegional: regDestino.id },
    });

    await tx.expedienteContratacion.updateMany({
      where: { idEmpleado: emp.id },
      data: { idRegional: regDestino.id },
    });

    return mov;
  });

  await registrarAuditoria(
    req.user!.id,
    idRegionalOrigen,
    'TRASLADO_REGIONAL',
    'movimientos_personal',
    `Trasladó a ${emp.apellido} ${emp.nombre} hacia ${regDestino.nombre}`
  );

  res.status(201).json(movimiento);
});

export default router;
