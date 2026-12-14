import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../utils/prisma';
import { authenticate, AuthRequest, isGestorUser, signToken } from '../middlewares/auth';
import { registrarAuditoria } from '../utils/auditoria';
import { validarPasswordSegura } from '../utils/password';

const router = Router();

router.post('/login', async (req, res) => {
  const usuario = String(req.body?.usuario || '').trim();
  const password = String(req.body?.password || '');

  if (!usuario || !password) {
    res.status(400).json({ error: 'Usuario y contraseña obligatorios' });
    return;
  }

  const user = await prisma.usuario.findFirst({
    where: {
      nombreUsuario: { equals: usuario, mode: 'insensitive' },
      activo: true,
    },
    include: { rol: true, regional: true },
  });

  const hashCompat = user?.passwordHash ? user.passwordHash.replace(/^\$2y\$/, '$2a$') : '';
  if (!user || !(await bcrypt.compare(password, hashCompat))) {
    res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    return;
  }

  const payload = {
    id: user.id,
    nombreUsuario: user.nombreUsuario,
    nombreCompleto: user.nombreCompleto,
    rol: user.rol.nombre,
    idRol: user.idRol,
    idRegional: user.idRegional,
    idEmpleado: user.idEmpleado,
    accesoTotal: user.accesoTotal,
  };

  const token = signToken(payload);
  await registrarAuditoria(
    user.id,
    user.idRegional,
    'LOGIN',
    'usuarios',
    `Inicio de sesión exitoso (${user.regional?.nombre || 'La Paz'})`
  );

  res.json({
    token,
    user: {
      ...payload,
      esGestor: isGestorUser(payload),
      regional: user.regional,
      debeCambiarPassword: user.debeCambiarPassword,
    },
  });
});

router.get('/me', authenticate, async (req: AuthRequest, res) => {
  const user = await prisma.usuario.findUnique({
    where: { id: req.user!.id },
    include: { rol: true, regional: true },
  });
  if (!user) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return;
  }
  const activeReg = await prisma.regional.findUnique({ where: { id: req.activeRegionalId } });
  const regionales = isGestorUser(req.user)
    ? await prisma.regional.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } })
    : user.regional
      ? [user.regional]
      : [];

  res.json({
    user: {
      id: user.id,
      nombreUsuario: user.nombreUsuario,
      nombreCompleto: user.nombreCompleto,
      rol: user.rol.nombre,
      idRol: user.idRol,
      idRegional: user.idRegional,
      idEmpleado: user.idEmpleado,
      accesoTotal: user.accesoTotal,
      esGestor: isGestorUser(req.user),
      regional: activeReg || user.regional,
      debeCambiarPassword: user.debeCambiarPassword,
    },
    regionales,
  });
});

router.post('/cambiar-password', authenticate, async (req: AuthRequest, res) => {
  const actual = String(req.body?.actual || '');
  const nueva = String(req.body?.nueva || '');

  const errPass = validarPasswordSegura(nueva);
  if (errPass) {
    res.status(400).json({ error: errPass });
    return;
  }

  const user = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
  const hashCompat = user?.passwordHash ? user.passwordHash.replace(/^\$2y\$/, '$2a$') : '';
  if (!user || !(await bcrypt.compare(actual, hashCompat))) {
    res.status(400).json({ error: 'La contraseña actual es incorrecta.' });
    return;
  }

  const hash = await bcrypt.hash(nueva, 10);
  await prisma.usuario.update({
    where: { id: user.id },
    data: { passwordHash: hash, debeCambiarPassword: false },
  });

  await registrarAuditoria(user.id, req.activeRegionalId ?? null, 'CAMBIAR_PASSWORD', 'usuarios', 'Actualizó su contraseña');
  res.json({ message: 'Contraseña actualizada correctamente' });
});

export default router;
