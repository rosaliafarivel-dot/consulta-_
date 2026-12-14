import type { Request, Response } from 'express';
import type { AuthPayload } from './auth';
import { prisma } from '../utils/prisma';

export const prefijoIntegra = '@integra:';

// El servidor de INTEGRA comprueba el JWT, los permisos actuales y la sede.
// El navegador no decide el nombre del usuario, su rol ni la regional.
export async function validarIntegra(req: Request, res: Response): Promise<AuthPayload | null> {
  const sede = req.get('x-integra-sede-operacion');
  const origen = new URL(process.env.INTEGRA_API_ORIGIN || 'http://127.0.0.1:3011');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(origen.hostname) || !['http:', 'https:'].includes(origen.protocol)) {
    throw new Error('La validación de INTEGRA requiere un origen local');
  }
  const respuesta = await fetch(new URL('/api/rrhh/control-personal/sesion', origen), {
    headers: {
      Authorization: 'Bearer ' + req.headers.authorization!.slice('Integra '.length),
      ...(sede ? { 'X-Integra-Sede-Operacion': sede } : {}),
    },
    redirect: 'error', signal: AbortSignal.timeout(7000),
  });
  if (!respuesta.ok) {
    const estado = [400, 401, 403].includes(respuesta.status) ? respuesta.status : 503;
    await respuesta.body?.cancel();
    res.status(estado).json({ error: estado === 400 ? 'Seleccione una sede de operación en INTEGRA.' :
      estado === 503 ? 'No se pudo validar la sesión de INTEGRA.' : 'Verifique su sesión y los permisos de Recursos Humanos.' });
    return null;
  }
  const { data } = await respuesta.json() as { data: { id: number; regional: string; rol: string; nombre: string } };
  const nombreRol = data.rol === 'admin' ? 'Administrador' : data.rol === 'rrhh' ? 'Recursos Humanos' : null;
  if (!nombreRol || !Number.isSafeInteger(data.id) || data.id <= 0 || !data.regional) {
    res.sendStatus(403);
    return null;
  }
  const [regional, rol] = await Promise.all([
    prisma.regional.findUnique({ where: { codigo: data.regional } }),
    prisma.rol.findFirst({ where: { nombre: nombreRol } }),
  ]);
  if (!regional?.activo || !rol) {
    res.status(403).json({ error: 'Regional o rol de Control de personal no habilitado.' });
    return null;
  }

  // Las auditorías y movimientos requieren una FK local. Separar por sede y
  // rol evita reasignar registros históricos y no comparte cuentas ni claves.
  const nombreUsuario = prefijoIntegra + data.id + ':' + regional.id + ':' + rol.id;
  const where = { nombreUsuario };
  const nombreCompleto = data.nombre.slice(0, 150);
  const actor = await prisma.usuario.findUnique({ where }) ?? await prisma.usuario.upsert({
    where, update: {}, create: {
      nombreUsuario, nombreCompleto, idRegional: regional.id, idRol: rol.id, passwordHash: '!INTEGRA',
    },
  });
  if (!actor.activo || actor.passwordHash !== '!INTEGRA' || actor.idRol !== rol.id ||
      actor.idRegional !== regional.id || actor.idEmpleado !== null) {
    res.status(403).json({ error: 'El vínculo de usuario de INTEGRA no está habilitado.' });
    return null;
  }
  return { id: actor.id, nombreUsuario, nombreCompleto, rol: rol.nombre, idRol: rol.id,
    idRegional: regional.id, idEmpleado: null, accesoTotal: false };
}
