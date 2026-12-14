import { prefijoIntegra } from '../middlewares/integra';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, isGestorUser } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';
import { validarPasswordSegura } from '../utils/password';

const router = Router();
router.use(authenticate);

router.param('id', async (_req, res, next, valor) => {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1) { res.sendStatus(400); return; }
  const usuario = await prisma.usuario.findUnique({ where: { id }, select: { nombreUsuario: true } });
  if (usuario?.nombreUsuario.startsWith(prefijoIntegra)) { res.sendStatus(403); return; }
  next();
});
router.use((req, res, next) => {
  if (String(req.body?.nombreUsuario ?? '').trim().toLowerCase().startsWith(prefijoIntegra)) {
    res.sendStatus(400);
    return;
  }
  next();
});

router.get('/', async (req: AuthRequest, res) => {
  const idRegional = req.activeRegionalId!;
  const esGestor = isGestorUser(req.user);

  const [usuarios, roles, regionales] = await Promise.all([
    prisma.usuario.findMany({
      where: { NOT: { nombreUsuario: { startsWith: prefijoIntegra } }, ...(esGestor ? { OR: [{ idRegional }, { nombreUsuario: 'gestor' }] } : { idRegional }) },
      include: { rol: true, regional: true, empleado: { select: { telefono: true } } },
      orderBy: { nombreCompleto: 'asc' },
    }),
    prisma.rol.findMany({ orderBy: { id: 'asc' } }),
    prisma.regional.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
  ]);

  res.json({
    usuarios: usuarios.map((u: typeof usuarios[number]) => ({
      id: u.id,
      nombreUsuario: u.nombreUsuario,
      nombreCompleto: u.nombreCompleto === 'Administrador Principal' && u.regional?.nombre ? `Administrador ${u.regional.nombre}` : u.nombreCompleto,
      idRol: u.idRol,
      rol: u.rol.nombre,
      idRegional: u.idRegional,
      regional: u.regional?.nombre || 'Sin asignar',
      telefono: u.empleado?.telefono || '',
      activo: u.activo,
      accesoTotal: u.accesoTotal,
    })),
    roles,
    regionales,
  });
});

router.post('/', async (req: AuthRequest, res) => {
  const esGestor = isGestorUser(req.user);
  const esAdmin = req.user!.rol.toLowerCase() === 'administrador';

  if (!esGestor && !esAdmin) {
    res.status(403).json({ error: 'No tiene permisos para crear usuarios.' });
    return;
  }

  const { nombreUsuario, nombreCompleto, idRol, idRegional, password, accesoTotal, idEmpleado } = req.body;
  if (!nombreUsuario || !nombreCompleto || !idRol || !password) {
    res.status(400).json({ error: 'Complete todos los campos obligatorios.' });
    return;
  }
  if (String(password) !== 'cambiameCsc') {
    const errPass = validarPasswordSegura(String(password));
    if (errPass) {
      res.status(400).json({ error: errPass });
      return;
    }
  }

  const rol = await prisma.rol.findUnique({ where: { id: Number(idRol) } });
  if (!rol) {
    res.status(400).json({ error: 'Rol inválido.' });
    return;
  }

  if (esGestor && rol.nombre.toLowerCase() === 'empleado') {
    res.status(403).json({ error: 'El usuario Gestor solo puede crear usuarios de regionales (Administrador o Supervisor), no personal.' });
    return;
  }
  if (!esGestor && rol.nombre.toLowerCase() !== 'empleado') {
    res.status(403).json({ error: 'En su regional solo puede crear usuarios con rol Personal (Empleado).' });
    return;
  }

  const existente = await prisma.usuario.findFirst({
    where: { nombreUsuario: { equals: String(nombreUsuario).trim(), mode: 'insensitive' } },
  });
  if (existente) {
    res.status(409).json({ error: 'Ese nombre de usuario ya existe en el sistema.' });
    return;
  }

  const targetRegionalId = esGestor && idRegional ? Number(idRegional) : req.activeRegionalId!;

  if (esGestor) {
    const yaTieneRol = await prisma.usuario.findFirst({
      where: {
        idRegional: targetRegionalId,
        idRol: rol.id,
        activo: true,
        nombreUsuario: { not: 'gestor' }, NOT: { nombreUsuario: { startsWith: prefijoIntegra } },
      },
    });
    if (yaTieneRol) {
      res.status(409).json({
        error: `La regional seleccionada ya tiene un usuario activo con el rol ${rol.nombre} (${yaTieneRol.nombreUsuario}). No puede tener dos.`,
      });
      return;
    }
  }

  const passwordHash = await bcrypt.hash(String(password), 10);

  const nuevo = await prisma.usuario.create({
    data: {
      nombreUsuario: String(nombreUsuario).trim(),
      nombreCompleto: String(nombreCompleto).trim(),
      passwordHash,
      idRol: rol.id,
      idRegional: targetRegionalId,
      idEmpleado: idEmpleado ? Number(idEmpleado) : null,
      activo: true,
      debeCambiarPassword: String(password) === 'cambiameCsc',
      accesoTotal: rol.nombre.toLowerCase() === 'administrador' ? true : Boolean(accesoTotal),
    },
    include: { rol: true, regional: true },
  });

  await registrarAuditoria(req.user!.id, targetRegionalId, 'CREAR_USUARIO', 'usuarios', `Creó usuario ${nuevo.nombreUsuario} (${rol.nombre})`);
  res.status(201).json({
    id: nuevo.id,
    nombreUsuario: nuevo.nombreUsuario,
    nombreCompleto: nuevo.nombreCompleto,
    rol: nuevo.rol.nombre,
    regional: nuevo.regional?.nombre,
  });
});

router.patch('/:id/estado', async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user) && req.user!.rol.toLowerCase() !== 'administrador') {
    res.status(403).json({ error: 'Sin permisos' });
    return;
  }
  const id = Number(req.params.id);
  const { activo } = req.body;
  const u = await prisma.usuario.update({ where: { id }, data: { activo: Boolean(activo) } });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'ESTADO_USUARIO', 'usuarios', `Usuario ${u.nombreUsuario} activo=${u.activo}`);
  res.json({ id: u.id, activo: u.activo });
});

router.put('/:id', async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user) && req.user!.rol.toLowerCase() !== 'administrador') {
    res.status(403).json({ error: 'Sin permisos' });
    return;
  }
  const id = Number(req.params.id);
  const { nombreCompleto, nombreUsuario, idRol, idRegional } = req.body;
  const existente = await prisma.usuario.findUnique({ where: { id } });
  if (!existente) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return;
  }
  const targetRolId = idRol ? Number(idRol) : existente.idRol;
  const targetRegionalId = idRegional ? Number(idRegional) : existente.idRegional;
  if (isGestorUser(req.user) && existente.activo && targetRegionalId) {
    const rolDestino = await prisma.rol.findUnique({ where: { id: targetRolId } });
    if (rolDestino && rolDestino.nombre.toLowerCase() !== 'empleado') {
      const yaTieneRol = await prisma.usuario.findFirst({
        where: {
          id: { not: id },
          idRegional: targetRegionalId,
          idRol: targetRolId,
          activo: true,
          nombreUsuario: { not: 'gestor' }, NOT: { nombreUsuario: { startsWith: prefijoIntegra } },
        },
      });
      if (yaTieneRol) {
        res.status(409).json({
          error: `La regional seleccionada ya tiene un usuario activo con el rol ${rolDestino.nombre} (${yaTieneRol.nombreUsuario}). No puede tener dos.`,
        });
        return;
      }
    }
  }

  const actualizado = await prisma.usuario.update({
    where: { id },
    data: {
      nombreCompleto: nombreCompleto ? String(nombreCompleto).trim() : existente.nombreCompleto,
      nombreUsuario: nombreUsuario ? String(nombreUsuario).trim() : existente.nombreUsuario,
      idRol: targetRolId,
      idRegional: targetRegionalId,
    },
  });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'EDITAR_USUARIO', 'usuarios', `Editó usuario ${actualizado.nombreUsuario}`);
  res.json(actualizado);
});

router.patch('/:id/password', async (req: AuthRequest, res) => {
  if (!isGestorUser(req.user) && req.user!.rol.toLowerCase() !== 'administrador') {
    res.status(403).json({ error: 'Sin permisos' });
    return;
  }
  const id = Number(req.params.id);
  const password = String(req.body.password || '');
  const errPass = validarPasswordSegura(password);
  if (errPass) {
    res.status(400).json({ error: errPass });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const u = await prisma.usuario.update({
    where: { id },
    data: { passwordHash, debeCambiarPassword: true },
  });
  await registrarAuditoria(req.user!.id, req.activeRegionalId ?? null, 'CAMBIAR_PASSWORD', 'usuarios', `Restableció contraseña de ${u.nombreUsuario}`);
  res.json({ ok: true, nombreUsuario: u.nombreUsuario });
});

export default router;
