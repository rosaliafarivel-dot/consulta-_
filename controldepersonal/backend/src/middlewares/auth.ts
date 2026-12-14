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

const JWT_SECRET = process.env.JWT_SECRET || 'control_personal_csc_2026_super_secret';

export function signToken(payload: AuthPayload): string {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '12h') as jwt.SignOptions['expiresIn'];
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

export function isGestorUser(user?: AuthPayload): boolean {
  return !!user && user.nombreUsuario.trim().toLowerCase() === 'gestor';
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autenticado' });
    return;
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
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
