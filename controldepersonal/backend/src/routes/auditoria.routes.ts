import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, isGestorUser } from '../middlewares/auth';

const router = Router();

router.get('/auditoria', authenticate, async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const esGestor = isGestorUser(req.user);

  const where: any = { idRegional };
  if (!esGestor) {
    where.accion = { not: 'LOGIN' };
    where.usuario = { nombreUsuario: { not: 'gestor' } };
  }

  const registros = await prisma.auditoria.findMany({
    where,
    include: { usuario: { select: { nombreUsuario: true, nombreCompleto: true } } },
    orderBy: { fecha: 'desc' },
    take: 150,
  });
  res.json(registros);
});

router.get('/catalogos', authenticate, async (_req, res) => {
  const [regionales, tiposContrato, tiposDocumento, tiposPermiso] = await Promise.all([
    prisma.regional.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.tipoContrato.findMany({ orderBy: { id: 'asc' } }),
    prisma.tipoDocumento.findMany({ orderBy: { id: 'asc' } }),
    prisma.tipoPermiso.findMany({ where: { activo: true }, orderBy: { id: 'asc' } }),
  ]);
  res.json({ regionales, tiposContrato, tiposDocumento, tiposPermiso });
});

export default router;
