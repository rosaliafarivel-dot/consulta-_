const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/prisma-client');
const env = require('../../config/env');
const ApiError = require('../../utils/api-error');
const { falla } = require('./reglas');

const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function formatearFechaLatam(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function formatearPeriodoNombre(clave) {
  const [y, m] = String(clave || '').split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return clave;
  return `${MESES_ES[m - 1]} ${y}`;
}

function formatearRangosPeriodos(claves) {
  const ordenadas = [...new Set(claves)].filter(c => /^\d{4}-(?:0[1-9]|1[0-2])$/.test(c)).sort();
  if (!ordenadas.length) return { periodos: [], periodosTexto: '' };
  const indice = c => { const [y, m] = c.split('-').map(Number); return y * 12 + m; };
  const rangos = [];
  for (const c of ordenadas) {
    const ultimo = rangos.at(-1);
    if (ultimo && indice(ultimo.fin) + 1 === indice(c)) ultimo.fin = c;
    else rangos.push({ inicio: c, fin: c });
  }
  const periodosTexto = rangos
    .map(r => r.inicio === r.fin ? formatearPeriodoNombre(r.inicio) : `${formatearPeriodoNombre(r.inicio)} a ${formatearPeriodoNombre(r.fin)}`)
    .join(', ');
  return { periodos: ordenadas.map(formatearPeriodoNombre), periodosTexto };
}

function extraerClavesPeriodosInforme(informe) {
  const claves = new Set();
  if (informe?.notaCargo?.periodoMora && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(informe.notaCargo.periodoMora)) {
    claves.add(informe.notaCargo.periodoMora);
  }
  let raw = informe?.detallePeriodos;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); }
    catch { raw = raw.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/g); }
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const p = typeof item === 'string' ? item : item?.periodo;
      if (p && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(p)) claves.add(p);
    }
  }
  return [...claves];
}

async function obtenerProcesoCoactivoActivo(empresaId) {
  if (!prisma.informeCoactivo?.findMany) return null;
  const informes = await prisma.informeCoactivo.findMany({
    where: { empresaId, estadoProceso: { in: ['EN_PROCESO', 'SENTENCIA'] } },
    orderBy: [{ fechaEmision: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      numeroInforme: true,
      fechaEmision: true,
      detallePeriodos: true,
      notaCargo: { select: { periodoMora: true } },
    },
  });
  if (!Array.isArray(informes) || !informes.length) return null;

  let pagados = new Set();
  if (prisma.matrizControlAportes?.findMany) {
    const matrices = await prisma.matrizControlAportes.findMany({
      where: { empresaId, OR: [{ estadoAporte: 'VIGENTE' }, { fechaPago: { not: null } }] },
      select: { periodoGestion: true, periodoMes: true },
    });
    if (Array.isArray(matrices)) {
      pagados = new Set(matrices.map(m => `${m.periodoGestion}-${String(m.periodoMes).padStart(2, '0')}`));
    }
  }

  const informesPendientes = [];
  const clavesPendientes = [];
  for (const inf of informes) {
    const claves = extraerClavesPeriodosInforme(inf).filter(c => !pagados.has(c));
    if (claves.length || !extraerClavesPeriodosInforme(inf).length) {
      informesPendientes.push(inf);
      clavesPendientes.push(...claves);
    }
  }
  if (!informesPendientes.length) return null;

  const primero = informesPendientes[0];
  const fechaInicioIso = primero.fechaEmision ? new Date(primero.fechaEmision).toISOString().slice(0, 10) : null;
  const { periodos, periodosTexto } = formatearRangosPeriodos(clavesPendientes);
  return {
    activo: true,
    fechaInicioIso,
    fechaInicio: formatearFechaLatam(fechaInicioIso),
    periodos,
    periodosTexto: periodosTexto || 'períodos en mora',
    numeroInforme: primero.numeroInforme || null,
  };
}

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

function contextoEmpresa({ tipoEmpleador }) {
  if (tipoEmpleador === 'PUBLICO' || tipoEmpleador === 'PRIVADO') return tipoEmpleador;
  return null;
}

function perfilEmpresa(a) {
  const e = a.empresa;
  const { congelamiento, procesoCoactivo } = a;
  return { id: e.id, emp_id: e.id, razonSocial: e.razonSocial, nit: e.nit, numeroPatronal: a.numeroPatronal || e.numeroPatronal,
      direccion: e.direccion, telefono: e.telefono, tipoEmpleador: e.tipoEmpleador, debeCambiarPassword: a.debeCambiarPassword,
      contextoEmpresa: contextoEmpresa(e),
      congelada: Boolean(congelamiento), congelamiento, procesoCoactivo,
      representanteLegal: e.representanteLegal || '' };
}

function sesion(a) {
  const e = a.empresa;
  const empresa = perfilEmpresa(a);
  const { debeCambiarPassword, congelada, congelamiento, procesoCoactivo } = empresa;
  return { token: jwt.sign({ sub: `empleador-${e.id}`, empresaId: e.id, version: a.version, rolCodigo: 'PORTAL_EMPLEADOR' }, env.jwtSecret, { expiresIn: '8h', audience: 'portal-empleador' }),
    empresa, debeCambiarPassword, congelada, congelamiento, procesoCoactivo };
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
  const [congelamiento, procesoCoactivo] = await Promise.all([
    obtenerCongelamientoActivo(a.empresaId),
    obtenerProcesoCoactivoActivo(a.empresaId),
  ]);
  return sesion({ ...a, congelamiento, procesoCoactivo });
}
async function identidad(token, permitirCambio = false) {
  let p;
  try { p = jwt.verify(token || '', env.jwtSecret, { audience: 'portal-empleador', algorithms: ['HS256'] }); }
  catch { falla('Sesión patronal inválida o expirada.', 401); }
  if (p.rolCodigo !== 'PORTAL_EMPLEADOR' || !Number.isSafeInteger(p.empresaId) || p.sub !== `empleador-${p.empresaId}`) falla('Sesión patronal inválida.', 401);
  const a = await prisma.accesoPortal.findUnique({ where: { empresaId: p.empresaId }, include: { empresa: true } });
  if (!a?.activo || !empresaVigente(a.empresa.estado) || a.version !== p.version) falla('La sesión patronal ya no está autorizada.', 401);
  if (a.debeCambiarPassword && !permitirCambio) falla('Actualice la contraseña inicial antes de operar.', 403);
  const [congelamiento, procesoCoactivo] = await Promise.all([
    obtenerCongelamientoActivo(a.empresaId),
    obtenerProcesoCoactivoActivo(a.empresaId),
  ]);
  return { ...a, congelamiento, procesoCoactivo, contextoEmpresa: contextoEmpresa(a.empresa) };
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
  try {
    const permiteCambioPendiente = req.path === '/cambiar-password' || (req.method === 'GET' && req.path === '/sesion');
    req.portal = await identidad(tokenDe(req), permiteCambioPendiente);
    res.set('Cache-Control', 'no-store');
    next();
  }
  catch (e) { next(e); }
}
function limitarEmpresa(req, res, next) {
  try {
    for (const id of [req.params.empresaId, req.query.empresaId, req.body?.empresaId]) {
      if (id !== undefined && Number(id) !== req.portal.empresaId) falla('No tiene acceso a esta empresa.', 403);
    }
    if (req.portal?.congelamiento && req.path !== '/cambiar-password') {
      falla('Su cuenta se encuentra congelada. Apersónese a las oficinas de la Oficina Nacional (6 de Obrajes, Rincón Alto) para su conciliación.', 423);
    }
    if (req.body && !Buffer.isBuffer(req.body)) req.body.empresaId = req.portal.empresaId;
    next();
  } catch (e) { next(e); }
}
function bloquearSiProcesoCoactivo(req, res, next) {
  const pc = req.portal?.procesoCoactivo;
  if (pc?.activo) {
    return next(new ApiError(
      423,
      'PROCESO_COACTIVO_PENDIENTE',
      `No puede declarar períodos porque cuenta con un Proceso Coactivo pendiente correspondiente a ${pc.periodosTexto} (iniciado el ${pc.fechaInicio}). Apersónese a la Oficina Nacional (6 de Obrajes, Rincón Alto) para conciliar.`
    ));
  }
  return next();
}

module.exports = {
  autenticar,
  identidad,
  perfilEmpresa,
  cambiarPassword,
  autenticarPeticion,
  limitarEmpresa,
  bloquearSiProcesoCoactivo,
  tokenDe,
  limitarIntentos,
  obtenerCongelamientoActivo,
  obtenerProcesoCoactivoActivo,
};
