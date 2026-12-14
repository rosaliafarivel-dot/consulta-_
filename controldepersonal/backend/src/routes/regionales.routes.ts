import { Router } from 'express';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, isGestorUser } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';

const router = Router();

function normalizarCodigo(nombre: string, codigo?: string): string {
  const base = (codigo && codigo.trim() ? codigo : nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `REG_${Date.now()}`;
}

router.get('/', authenticate, async (req: AuthRequest, res) => {
  const esGestor = isGestorUser(req.user);
  const regionales = await prisma.regional.findMany({
    where: esGestor ? undefined : { activo: true },
    include: {
      usuarios: {
        where: {
          activo: true,
          nombreUsuario: { not: 'gestor' },
          rol: { nombre: { not: 'Empleado' } },
        },
        include: { rol: true },
      },
    },
    orderBy: { nombre: 'asc' },
  });

  res.json(
    regionales.map((r) => ({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      activo: r.activo,
      usuariosRegionales: r.usuarios.map((u) => ({
        id: u.id,
        nombreUsuario: u.nombreUsuario,
        nombreCompleto: u.nombreCompleto,
        idRol: u.idRol,
        rol: u.rol.nombre,
      })),
    }))
  );
});

router.post('/', authenticate, async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user)) {
    res.status(403).json({ error: 'Solo el usuario Gestor puede crear regionales.' });
    return;
  }

  const nombre = String(req.body?.nombre || '').trim();
  const codigo = normalizarCodigo(nombre, req.body?.codigo ? String(req.body.codigo) : undefined);
  if (!nombre) {
    res.status(400).json({ error: 'El nombre de la regional es obligatorio.' });
    return;
  }

  const duplicado = await prisma.regional.findFirst({
    where: {
      OR: [
        { codigo: { equals: codigo, mode: 'insensitive' } },
        { nombre: { equals: nombre, mode: 'insensitive' } },
      ],
    },
  });
  if (duplicado) {
    res.status(409).json({ error: 'Ya existe una regional con ese nombre o código.' });
    return;
  }

  const nueva = await prisma.regional.create({
    data: { codigo, nombre, activo: true },
  });

  await registrarAuditoria(req.user!.id, nueva.id, 'CREAR_REGIONAL', 'regionales', `Creó regional ${nueva.nombre} (${nueva.codigo})`);
  res.status(201).json(nueva);
});

router.put('/:id', authenticate, async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user)) {
    res.status(403).json({ error: 'Solo el usuario Gestor puede editar regionales.' });
    return;
  }

  const id = Number(req.params.id);
  const nombre = String(req.body?.nombre || '').trim();
  const codigo = normalizarCodigo(nombre, req.body?.codigo ? String(req.body.codigo) : undefined);
  if (!nombre) {
    res.status(400).json({ error: 'El nombre de la regional es obligatorio.' });
    return;
  }

  const duplicado = await prisma.regional.findFirst({
    where: {
      id: { not: id },
      OR: [
        { codigo: { equals: codigo, mode: 'insensitive' } },
        { nombre: { equals: nombre, mode: 'insensitive' } },
      ],
    },
  });
  if (duplicado) {
    res.status(409).json({ error: 'Ya existe otra regional con ese nombre o código.' });
    return;
  }

  const actualizada = await prisma.regional.update({
    where: { id },
    data: { nombre, codigo },
  });

  await registrarAuditoria(req.user!.id, id, 'EDITAR_REGIONAL', 'regionales', `Editó regional ${actualizada.nombre} (${actualizada.codigo})`);
  res.json(actualizada);
});

router.patch('/:id/estado', authenticate, async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user)) {
    res.status(403).json({ error: 'Solo el usuario Gestor puede cambiar el estado de regionales.' });
    return;
  }

  const id = Number(req.params.id);
  const existente = await prisma.regional.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Regional no encontrada.' });
    return;
  }

  const activo = req.body?.activo !== undefined ? Boolean(req.body.activo) : !existente.activo;
  const actualizada = await prisma.regional.update({ where: { id }, data: { activo } });
  await registrarAuditoria(req.user!.id, id, 'ESTADO_REGIONAL', 'regionales', `Regional ${actualizada.nombre} activo=${activo}`);
  res.json(actualizada);
});

export default router;
