import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, requireEditable } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();

// Adendas y Modificatorios de la regional activa
router.get('/', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const q = String(req.query.q || '').trim();
  const adendas = await prisma.adendaContrato.findMany({
    where: {
      idRegional,
      ...(q
        ? {
            OR: [
              { nroAdenda: { contains: q, mode: 'insensitive' } },
              { empleado: { nombre: { contains: q, mode: 'insensitive' } } },
              { empleado: { apellido: { contains: q, mode: 'insensitive' } } },
              { empleado: { ci: { contains: q } } },
            ],
          }
        : {}),
    },
    include: { empleado: { include: { tipoContrato: true } }, contrato: true },
    orderBy: { creadoEn: 'desc' },
  });

  // Contratos vigentes que pueden recibir una adenda
  const contratos = await prisma.contrato.findMany({
    where: { idRegional, estado: 'Vigente' },
    include: {
      empleado: { include: { tipoContrato: true } },
      adendas: { where: { estado: 'Vigente' }, select: { id: true } },
    },
    orderBy: { fechaFin: 'asc' },
  });

  res.json({ adendas, contratos });
});

router.patch('/:id/estado', authenticate, requireEditable, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const estado = String(req.body?.estado || '');
  if (!['Vigente', 'Anulada'].includes(estado)) {
    res.status(400).json({ error: 'Estado inválido' });
    return;
  }
  const adenda = await prisma.adendaContrato.update({ where: { id }, data: { estado } });
  await registrarAuditoria(req.user!.id, req.activeRegionalId!, 'ESTADO_ADENDA', 'adendas_contrato', `Adenda ${adenda.nroAdenda} → ${estado}`);
  res.json(adenda);
});

export default router;
