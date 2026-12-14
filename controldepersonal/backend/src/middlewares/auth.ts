import { validarIntegra } from './integra';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthPayload {
  id: number;
  nombreUsuario: string;
  nombreCompleto: string;
  rol: string;
  idRol: number;
  idRegional: number | null;
  idEmpleado: number | null;
  accesoTotal: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthPayload;
  activeRegionalId?: number;
}

function claveJWT(): string {
  const clave = process.env.JWT_SECRET;
  if (!clave || clave.length < 32) throw new Error('Configure JWT_SECRET de Control de Personal con una clave privada de al menos 32 caracteres');
  return clave;
}
const JWT_SECRET = claveJWT();

const opcionesDocumento = {
  path: '/personal-api/documentos', httpOnly: true, sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
};

// Las vistas PDF no envían el header Authorization. Esta cookie sólo sirve
// para documentos y no prolonga la validez del token de la sesión.
export function sesionDocumentos(res: Response, token?: string) {
  if (!token) return res.clearCookie('cp_doc', opcionesDocumento);
  const payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  const doc = jwt.sign({ sub: String(payload.id), exp: payload.exp }, JWT_SECRET, { audience: 'cp-doc' });
  return res.cookie('cp_doc', doc, opcionesDocumento);
}

export function usuarioDocumento(req: Request): number | null {
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)cp_doc=([^;]+)/)?.[1];
  if (!cookie) return null;
  try {
    const datos = jwt.verify(cookie, JWT_SECRET, { audience: 'cp-doc' });
    return Number(datos.sub) || null;
  } catch { return null; }
}

export function signToken(payload: AuthPayload, duracion?: string): string {
  const expiresIn = (duracion || process.env.JWT_EXPIRES_IN || '12h') as jwt.SignOptions['expiresIn'];
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

export function isGestorUser(user?: AuthPayload): boolean {
  return !!user && user.nombreUsuario.trim().toLowerCase() === 'gestor';
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (header?.startsWith('Integra ')) {
    try {
      const usuario = await validarIntegra(req, res);
      if (!usuario) return;
      req.user = usuario;
      req.activeRegionalId = usuario.idRegional!;
      sesionDocumentos(res, signToken(usuario, '15m'));
      next();
    } catch {
      res.status(503).json({ error: 'No se pudo conectar con la sesión de INTEGRA.' });
    }
    return;
  }
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    if (!Number.isInteger(decoded.id) || 'aud' in decoded) throw new Error('Sesión inválida');
    req.user = decoded;

    // Gestor Nacional puede consultar cualquier regional vía header x-regional-id
    const headerRegId = Number(req.headers['x-regional-id'] || 0);
    if (isGestorUser(decoded) && headerRegId > 0) {
      req.activeRegionalId = headerRegId;
    } else {
      req.activeRegionalId = decoded.idRegional ?? 1;
    }

    next();
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

export function requireRoles(rolesPermitidos: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }
    const rolActual = req.user.rol.toLowerCase();
    const ok = rolesPermitidos.some((r) => r.toLowerCase() === rolActual);
    if (!ok) {
      res.status(403).json({ error: 'No tiene permisos para realizar esta acción' });
      return;
    }
    next();
  };
}

export function requireEditable(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }
  if (req.user.rol.toLowerCase() === 'supervisor') {
    res.status(403).json({ error: 'Modo solo lectura (Supervisor / Gestor Nacional)' });
    return;
  }
  if (!['administrador', 'super administrador', 'recursos humanos', 'rrhh'].includes(req.user.rol.toLowerCase())) {
    res.status(403).json({ error: 'Se requiere rol Administrador o Recursos Humanos' });
    return;
  }
  next();
}
