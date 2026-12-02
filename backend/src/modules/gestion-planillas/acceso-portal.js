const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/prisma-client');
const env = require('../../config/env');
const { falla } = require('./reglas');

const empresaVigente = (estado) => ['activo', 'alta'].includes(String(estado || '').trim().toLowerCase());

async function obtenerCongelamientoActivo(empresaId) {
  if (!prisma.congelamientoMora?.findFirst) return null;
  const c = await prisma.congelamientoMora.findFirst({
    where: { empresaId },
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      fecha: true,
      motivo: true,
      referencia: true,
      informeCoactivo: { select: { numeroInforme: true } },
    },
  });
  if (!c) return null;
  return {
    id: c.id,
    fechaCongelamiento: c.fecha ? new Date(c.fecha).toISOString().slice(0, 10) : null,
    motivo: c.motivo || null,
    referencia: c.referencia || null,
    numeroInforme: c.informeCoactivo?.numeroInforme || null,
  };
}

function sesion(a, congelamiento = null) {
  const e = a.empresa;
  return { token: jwt.sign({ sub: `empleador-${e.id}`, empresaId: e.id, version: a.version, rolCodigo: 'PORTAL_EMPLEADOR' }, env.jwtSecret, { expiresIn: '8h', audience: 'portal-empleador' }),
    debeCambiarPassword: a.debeCambiarPassword,
    congelada: Boolean(congelamiento),
    congelamiento,
    empresa: { id: e.id, emp_id: e.id, razonSocial: e.razonSocial, nit: e.nit, numeroPatronal: a.numeroPatronal || e.numeroPatronal,
      direccion: e.direccion, telefono: e.telefono, tipoEmpleador: e.tipoEmpleador, debeCambiarPassword: a.debeCambiarPassword,
      congelada: Boolean(congelamiento), congelamiento,
      representanteLegal: e.representanteLegal || '' } };
}
async function autenticar({ numeroPatronal, nit, contrasena } = {}) {
  if (typeof contrasena !== 'string' || !contrasena || Buffer.byteLength(contrasena) > 72) falla('Credenciales inválidas.', 401);
  const patronal = typeof numeroPatronal === 'string' ? numeroPatronal.trim() : '';
  const documento = typeof nit === 'string' ? nit.trim() : '';
  if (!patronal && !documento) falla('Indique su número patronal o NIT.', 401);
  let a = await prisma.accesoPortal.findFirst({ where: patronal ? { numeroPatronal: patronal } : { empresa: { nit: documento } }, include: { empresa: true } });
  if (!a && patronal && !documento) a = await prisma.accesoPortal.findFirst({ where: { empresa: { nit: patronal } }, include: { empresa: true } });
  const patronalConGuiones = patronal.replace(/^(\d{3})(\d{2})(\d{4})$/, '$1-$2-$3');
  if (!a && patronalConGuiones !== patronal) {
    a = await prisma.accesoPortal.findFirst({ where: { numeroPatronal: patronalConGuiones }, include: { empresa: true } });
  }
  const claveValida = await bcrypt.compare(contrasena, a?.passwordHash || '');
  if (!a || !a.activo || !empresaVigente(a.empresa.estado) || !claveValida) falla('Credenciales inválidas o acceso patronal no habilitado.', 401);
  const congelamiento = await obtenerCongelamientoActivo(a.empresaId);
  return sesion(a, congelamiento);
}
async function identidad(token, permitirCambio = false) {
  let p;
  try { p = jwt.verify(token || '', env.jwtSecret, { audience: 'portal-empleador', algorithms: ['HS256'] }); }
  catch { falla('Sesión patronal inválida o expirada.', 401); }
  if (p.rolCodigo !== 'PORTAL_EMPLEADOR' || !Number.isSafeInteger(p.empresaId) || p.sub !== `empleador-${p.empresaId}`) falla('Sesión patronal inválida.', 401);
  const a = await prisma.accesoPortal.findUnique({ where: { empresaId: p.empresaId }, include: { empresa: true } });
  if (!a?.activo || !empresaVigente(a.empresa.estado) || a.version !== p.version) falla('La sesión patronal ya no está autorizada.', 401);
  if (a.debeCambiarPassword && !permitirCambio) falla('Actualice la contraseña inicial antes de operar.', 403);
  a.congelamiento = await obtenerCongelamientoActivo(a.empresaId);
  return a;
}
async function cambiarPassword(body, token) {
  const a = await identidad(token, true);
  const claveValida = typeof body.passwordActual === 'string' && Buffer.byteLength(body.passwordActual) <= 72
    && await bcrypt.compare(body.passwordActual, a.passwordHash);
  if (!claveValida) falla('La contraseña actual no es correcta.', 403);
  if (typeof body.passwordNuevo !== 'string' || body.passwordNuevo.length < 8 || Buffer.byteLength(body.passwordNuevo) > 72 || body.passwordNuevo === body.passwordActual) falla('Use una contraseña diferente, de 8 a 72 bytes.');
  const passwordHash = await bcrypt.hash(body.passwordNuevo, 12);
  const cambio = await prisma.accesoPortal.updateMany({ where: { empresaId: a.empresaId, version: a.version }, data: { passwordHash, debeCambiarPassword: false, version: { increment: 1 } } });
  if (!cambio.count) falla('La credencial cambió. Inicie sesión nuevamente.', 409);
  return { ok: true, mensaje: 'Contraseña actualizada.', ...sesion({ ...a, passwordHash, debeCambiarPassword: false, version: a.version + 1 }) };
}
const tokenDe = req => /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
const intentos = new Map();
function limitarIntentos(req, res, next) {
  const ahora = Date.now(), clave = req.ip;
  for (const [ip, dato] of intentos) if (dato.hasta <= ahora) intentos.delete(ip);
  const dato = intentos.get(clave) || { hasta: ahora + 60000, cantidad: 0 };
  dato.cantidad++; intentos.set(clave, dato);
  if (dato.cantidad > 30 || intentos.size > 10000) return res.status(429).set('Retry-After', '60').json({ error: { message: 'Demasiados intentos. Espere un minuto.' } });
  next();
}
async function autenticarPeticion(req, res, next) {
  try { req.portal = await identidad(tokenDe(req), req.path === '/cambiar-password'); res.set('Cache-Control', 'no-store'); next(); }
  catch (e) { next(e); }
}
function limitarEmpresa(req, res, next) {
  try {
    for (const id of [req.params.empresaId, req.query.empresaId, req.body?.empresaId]) {
      if (id !== undefined && Number(id) !== req.portal.empresaId) falla('No tiene acceso a esta empresa.', 403);
    }
    if (req.portal?.congelamiento && req.path !== '/cambiar-password') {
      falla('Su cuenta se encuentra congelada. Apersónese a las oficinas del Edificio Gaby para su conciliación.', 423);
    }
    if (req.body && !Buffer.isBuffer(req.body)) req.body.empresaId = req.portal.empresaId;
    next();
  } catch (e) { next(e); }
}
module.exports = { autenticar, identidad, cambiarPassword, autenticarPeticion, limitarEmpresa, tokenDe, limitarIntentos, obtenerCongelamientoActivo };
