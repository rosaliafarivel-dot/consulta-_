const crypto = require('node:crypto');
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

function extraerNumeroDireccion(direccion) {
  const texto = String(direccion || '').trim();
  if (!texto) return '';
  const conEtiqueta = /\b(?:N[°ºo]\.?|#|NUM\.?)\s*([0-9]+(?:-[A-Z0-9]+)?)\b/i.exec(texto);
  if (conEtiqueta) return conEtiqueta[1];
  const suelto = /\s([0-9]{2,5}(?:-[A-Z0-9]+)?)(?=[,\s]|$)/.exec(texto);
  return suelto ? suelto[1] : '';
}

function perfilEmpresa(a) {
  const e = a.empresa;
  const { congelamiento, procesoCoactivo } = a;
  const email = e.correoOficial || e.correoRepresentante || '';
  const numeroDireccion = e.numeroDireccion || extraerNumeroDireccion(e.direccion);
  return { id: e.id, emp_id: e.id, razonSocial: e.razonSocial, nit: e.nit, numeroPatronal: a.numeroPatronal || e.numeroPatronal,
      direccion: e.direccion || '', numeroDireccion, zona: e.zona || '',
      telefono: e.telefono || e.telefonoRepresentante || '', celularOficial: e.celularOficial || '',
      email, correoOficial: email,
      tipoEmpleador: e.tipoEmpleador, debeCambiarPassword: a.debeCambiarPassword,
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
function variantesIdentificadorPatronal(valor) {
  const original = typeof valor === 'string' ? valor.trim() : '';
  if (!original) return { original: '', limpio: '', sinGuiones: '', conGuionesCsc: '', candidatos: [] };
  const limpio = original.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '');
  const sinGuiones = limpio.replace(/-/g, '');
  const conGuionesCsc = sinGuiones.replace(/^(\d{3})(\d{2})(\d{4})$/, '$1-$2-$3');
  const extras = [];
  const match4 = /^(\d{3})-(\d{2})-(\d{4})$/.exec(limpio) || /^(\d{3})(\d{2})(\d{4})$/.exec(sinGuiones);
  if (match4) {
    extras.push(`${match4[1]}-${match4[2]}-${match4[3]}`);
    extras.push(`${match4[1]}${match4[2]}${match4[3]}`);
    if (match4[3].startsWith('0')) {
      const tres = match4[3].slice(1);
      extras.push(`${match4[1]}-${match4[2]}-${tres}`);
      extras.push(`${match4[1]}${match4[2]}${tres}`);
    }
  }
  const match3 = /^(\d{3})-(\d{2})-(\d{3})$/.exec(limpio) || /^(\d{3})(\d{2})(\d{3})$/.exec(sinGuiones);
  if (match3) {
    extras.push(`${match3[1]}-${match3[2]}-${match3[3]}`);
    extras.push(`${match3[1]}${match3[2]}${match3[3]}`);
    const cuatro = `0${match3[3]}`;
    extras.push(`${match3[1]}-${match3[2]}-${cuatro}`);
    extras.push(`${match3[1]}${match3[2]}${cuatro}`);
  }
  const candidatos = [...new Set([original, limpio, sinGuiones, conGuionesCsc, ...extras].filter(Boolean))];
  return { original, limpio, sinGuiones, conGuionesCsc, candidatos };
}

async function autenticar({ numeroPatronal, nit, contrasena } = {}) {
  if (typeof contrasena !== 'string' || !contrasena || Buffer.byteLength(contrasena) > 72) falla('Credenciales inválidas.', 401);
  const infoPatronal = variantesIdentificadorPatronal(numeroPatronal);
  const infoNit = variantesIdentificadorPatronal(nit);
  if (!infoPatronal.original && !infoNit.original) falla('Indique su número patronal o NIT.', 401);

  let a = null;
  const patronalBuscar = infoPatronal.original;
  const documentoBuscar = infoNit.original;
  if (patronalBuscar) {
    a = await prisma.accesoPortal.findFirst({ where: { numeroPatronal: patronalBuscar }, include: { empresa: true } });
    if (!a && infoPatronal.conGuionesCsc && infoPatronal.conGuionesCsc !== patronalBuscar) {
      a = await prisma.accesoPortal.findFirst({ where: { numeroPatronal: infoPatronal.conGuionesCsc }, include: { empresa: true } });
    }
    if (!a && infoPatronal.sinGuiones && infoPatronal.sinGuiones !== patronalBuscar) {
      a = await prisma.accesoPortal.findFirst({ where: { numeroPatronal: infoPatronal.sinGuiones }, include: { empresa: true } });
    }
    if (!a && !documentoBuscar) {
      a = await prisma.accesoPortal.findFirst({ where: { empresa: { nit: patronalBuscar } }, include: { empresa: true } });
    }
  } else if (documentoBuscar) {
    a = await prisma.accesoPortal.findFirst({ where: { empresa: { nit: documentoBuscar } }, include: { empresa: true } });
  }

  if (!a) {
    const condiciones = [];
    for (const candidato of infoPatronal.candidatos) {
      condiciones.push({ numeroPatronal: { equals: candidato, mode: 'insensitive' } });
      condiciones.push({ empresa: { numeroPatronal: { equals: candidato, mode: 'insensitive' } } });
    }
    const candidatosNit = [...new Set([
      ...infoNit.candidatos,
      ...(!infoNit.original ? [infoPatronal.original, infoPatronal.limpio, infoPatronal.sinGuiones] : []),
    ].filter(Boolean))];
    for (const doc of candidatosNit) {
      condiciones.push({ empresa: { nit: doc } });
    }
    if (condiciones.length) {
      a = await prisma.accesoPortal.findFirst({ where: { OR: condiciones }, include: { empresa: true } });
    }
  }
  if (!a && infoPatronal.sinGuiones && typeof prisma.accesoPortal.findMany === 'function') {
    const todosActivos = await prisma.accesoPortal.findMany({
      where: { activo: true },
      include: { empresa: true },
    });
    a = todosActivos.find(item => {
      const pAcceso = variantesIdentificadorPatronal(item.numeroPatronal).sinGuiones.toUpperCase();
      const pEmpresa = variantesIdentificadorPatronal(item.empresa?.numeroPatronal).sinGuiones.toUpperCase();
      const nitEmpresa = variantesIdentificadorPatronal(item.empresa?.nit).sinGuiones.toUpperCase();
      const buscado = infoPatronal.sinGuiones.toUpperCase();
      return buscado === pAcceso || buscado === pEmpresa || buscado === nitEmpresa;
    }) || null;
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

const CORREO_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EXPIRACION_RECUPERACION_MS = 15 * 60 * 1000;
const codigosRecuperacion = new Map();

function validarContrasenaNueva(clave) {
  if (typeof clave !== 'string' || clave.length < 8 || Buffer.byteLength(clave) > 72) {
    falla('La contraseña debe tener entre 8 y 72 caracteres.', 400);
  }
}

function correosAfiliacionesDe(empresa) {
  const candidatos = [empresa?.correoOficial, empresa?.correoRepresentante, empresa?.correoNotificaciones];
  return [...new Set(
    candidatos
      .map(c => String(c || '').trim().toLowerCase())
      .filter(c => CORREO_REGEX.test(c))
  )];
}

function enmascararCorreo(correo) {
  const [local, dominio] = String(correo || '').split('@');
  if (!local || !dominio) return '***';
  const visible = local.length <= 2 ? local[0] : `${local.slice(0, 2)}***`;
  return `${visible}@${dominio}`;
}

async function enviarCorreoRecuperacion({ destinatario, asunto, mensaje }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return { estado: 'SIMULADO' };
  }
  try {
    const nodemailer = require('nodemailer');
    const puerto = Number(process.env.SMTP_PORT || 587);
    const transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 15000,
    });
    const remitente = process.env.SMTP_FROM || process.env.SMTP_USER || 'notificaciones@cscyra.local';
    await transporte.sendMail({ from: remitente, to: destinatario, subject: asunto, text: mensaje });
    return { estado: 'ENVIADO' };
  } catch {
    return { estado: 'FALLIDO' };
  }
}

async function buscarEmpresaParaPortal({ numeroPatronal, nit } = {}) {
  const infoPatronal = variantesIdentificadorPatronal(numeroPatronal);
  const infoNit = variantesIdentificadorPatronal(nit);

  const condiciones = [];
  for (const candidato of infoPatronal.candidatos) {
    condiciones.push({ numeroPatronal: { equals: candidato, mode: 'insensitive' } });
    condiciones.push({ accesoPortal: { numeroPatronal: { equals: candidato, mode: 'insensitive' } } });
  }
  const candidatosNit = [...new Set([
    ...infoNit.candidatos,
    ...(!infoNit.original ? [infoPatronal.original, infoPatronal.limpio, infoPatronal.sinGuiones] : []),
  ].filter(Boolean))];
  for (const doc of candidatosNit) {
    condiciones.push({ nit: doc });
  }

  let empresa = condiciones.length
    ? await prisma.empresa.findFirst({ where: { OR: condiciones }, include: { accesoPortal: true } })
    : null;

  if (!empresa && infoPatronal.sinGuiones && typeof prisma.empresa.findMany === 'function') {
    const conAcceso = await prisma.empresa.findMany({
      include: { accesoPortal: true },
    });
    const candidatosUpper = new Set(infoPatronal.candidatos.map(c => variantesIdentificadorPatronal(c).sinGuiones.toUpperCase()));
    empresa = conAcceso.find(item => {
      const pEmpresa = variantesIdentificadorPatronal(item.numeroPatronal).sinGuiones.toUpperCase();
      const pAcceso = variantesIdentificadorPatronal(item.accesoPortal?.numeroPatronal).sinGuiones.toUpperCase();
      const nEmpresa = variantesIdentificadorPatronal(item.nit).sinGuiones.toUpperCase();
      return candidatosUpper.has(pEmpresa) || candidatosUpper.has(pAcceso) || candidatosUpper.has(nEmpresa);
    }) || null;
  }

  return empresa;
}

async function registrarNuevoAcceso({ numeroPatronal, nit, contrasena } = {}) {
  const infoPatronal = variantesIdentificadorPatronal(numeroPatronal);
  const infoNit = variantesIdentificadorPatronal(nit);
  if (!infoPatronal.original && !infoNit.original) {
    falla('Indique el Número Patronal asignado en Afiliaciones o su NIT.', 400);
  }
  validarContrasenaNueva(contrasena);

  const empresa = await buscarEmpresaParaPortal({ numeroPatronal, nit });
  if (!empresa || !empresaVigente(empresa.estado)) {
    falla('No se encontró una empresa activa con ese Número Patronal o NIT en Afiliaciones.', 404);
  }
  const nitEntrada = infoNit.sinGuiones;
  const nitEmpresa = variantesIdentificadorPatronal(empresa.nit).sinGuiones;
  if (nitEntrada && nitEmpresa && nitEmpresa !== nitEntrada) {
    falla('El NIT ingresado no corresponde al Número Patronal indicado.', 400);
  }
  if (empresa.accesoPortal) {
    falla('Esta empresa ya tiene una cuenta activa en el Portal. Ingrese con su contraseña o use «Recuperar contraseña».', 409);
  }

  const patronalFinal = empresa.numeroPatronal || infoPatronal.conGuionesCsc || infoPatronal.limpio;
  const passwordHash = await bcrypt.hash(contrasena, 12);
  const creado = await prisma.accesoPortal.create({
    data: {
      empresaId: empresa.id,
      numeroPatronal: patronalFinal,
      passwordHash,
      debeCambiarPassword: false,
      activo: true,
      version: 1,
    },
  });

  const [congelamiento, procesoCoactivo] = await Promise.all([
    obtenerCongelamientoActivo(empresa.id),
    obtenerProcesoCoactivoActivo(empresa.id),
  ]);
  return {
    ok: true,
    mensaje: 'Cuenta patronal activada correctamente.',
    ...sesion({ ...creado, empresa, congelamiento, procesoCoactivo }),
  };
}

function limpiarCodigosExpirados(ahora) {
  for (const [empId, reg] of codigosRecuperacion) {
    if (reg.expiresAt <= ahora) codigosRecuperacion.delete(empId);
  }
}

async function solicitarRecuperacion({ numeroPatronal, nit, correo } = {}) {
  const correoNorm = String(correo || '').trim().toLowerCase();
  if (!CORREO_REGEX.test(correoNorm)) falla('Ingrese un correo electrónico válido.', 400);
  if (!String(numeroPatronal || '').trim() && !String(nit || '').trim()) {
    falla('Indique su Número Patronal o NIT.', 400);
  }

  const empresa = await buscarEmpresaParaPortal({ numeroPatronal, nit });
  if (!empresa || !empresaVigente(empresa.estado)) {
    falla('No se encontró una empresa activa con ese Número Patronal o NIT.', 404);
  }
  if (!empresa.accesoPortal) {
    falla('Esta empresa aún no creó su contraseña en el Portal. Utilice la pestaña «Crear cuenta» con su Número Patronal.', 404);
  }
  if (!empresa.accesoPortal.activo) {
    falla('El acceso al Portal de esta empresa se encuentra deshabilitado.', 403);
  }

  const correos = correosAfiliacionesDe(empresa);
  if (!correos.length) {
    falla('Esta empresa no tiene un correo electrónico registrado en Afiliaciones. Acuda a Ventanilla de Afiliaciones para registrar su correo.', 422);
  }
  if (!correos.includes(correoNorm)) {
    falla('El correo ingresado no coincide con el correo registrado en Afiliaciones para esta empresa.', 403);
  }

  const ahora = Date.now();
  limpiarCodigosExpirados(ahora);
  const codigo = String(crypto.randomInt(100000, 1000000));
  const hash = crypto.createHash('sha256').update(codigo).digest('hex');
  codigosRecuperacion.set(empresa.id, {
    hash,
    version: empresa.accesoPortal.version,
    correo: correoNorm,
    expiresAt: ahora + EXPIRACION_RECUPERACION_MS,
    intentos: 0,
  });

  const envio = await enviarCorreoRecuperacion({
    destinatario: correoNorm,
    asunto: `CSCyRA · Código de recuperación Portal del Empleador (${empresa.razonSocial})`,
    mensaje: `Su código de verificación es: ${codigo} (válido por 15 minutos).`,
  });

  return {
    ok: true,
    enviadoPorCorreo: envio.estado === 'ENVIADO',
    modo: envio.estado,
    correoEnmascarado: enmascararCorreo(correoNorm),
    expiraEnMinutos: 15,
    mensaje: envio.estado === 'ENVIADO'
      ? `Se envió un código de verificación de 6 dígitos a ${enmascararCorreo(correoNorm)}.`
      : `Código de verificación generado para ${enmascararCorreo(correoNorm)} (servidor sin SMTP configurado; use el código de prueba mostrado).`,
    ...(envio.estado !== 'ENVIADO' && process.env.NODE_ENV !== 'production' ? { codigoPrueba: codigo } : {}),
  };
}

async function confirmarRecuperacion({ numeroPatronal, nit, correo, codigo, passwordNuevo } = {}) {
  const correoNorm = String(correo || '').trim().toLowerCase();
  const codigoLimpio = String(codigo || '').trim();
  if (!CORREO_REGEX.test(correoNorm)) falla('Ingrese un correo electrónico válido.', 400);
  if (!/^\d{6}$/.test(codigoLimpio)) falla('El código de verificación debe tener 6 dígitos.', 400);
  validarContrasenaNueva(passwordNuevo);

  const empresa = await buscarEmpresaParaPortal({ numeroPatronal, nit });
  if (!empresa || !empresaVigente(empresa.estado) || !empresa.accesoPortal?.activo) {
    falla('No se encontró un acceso activo al Portal para esta empresa.', 404);
  }

  const registro = codigosRecuperacion.get(empresa.id);
  const ahora = Date.now();
  if (!registro || registro.expiresAt <= ahora) {
    codigosRecuperacion.delete(empresa.id);
    falla('El código de verificación expiró o no fue solicitado. Solicite uno nuevo.', 400);
  }
  if (registro.correo !== correoNorm || registro.version !== empresa.accesoPortal.version) {
    falla('El código no corresponde a la solicitud vigente.', 400);
  }
  registro.intentos += 1;
  if (registro.intentos > 5) {
    codigosRecuperacion.delete(empresa.id);
    falla('Demasiados intentos incorrectos. Solicite un nuevo código de recuperación.', 429);
  }

  const hashEntrada = crypto.createHash('sha256').update(codigoLimpio).digest('hex');
  const coincide = crypto.timingSafeEqual(Buffer.from(hashEntrada, 'utf8'), Buffer.from(registro.hash, 'utf8'));
  if (!coincide) {
    falla('El código de verificación es incorrecto.', 400);
  }

  const passwordHash = await bcrypt.hash(passwordNuevo, 12);
  const cambio = await prisma.accesoPortal.updateMany({
    where: { empresaId: empresa.id, version: empresa.accesoPortal.version },
    data: { passwordHash, debeCambiarPassword: false, version: { increment: 1 } },
  });
  if (!cambio.count) falla('La credencial cambió. Solicite un nuevo código.', 409);

  codigosRecuperacion.delete(empresa.id);
  const actualizado = await prisma.accesoPortal.findUnique({ where: { empresaId: empresa.id } });
  const [congelamiento, procesoCoactivo] = await Promise.all([
    obtenerCongelamientoActivo(empresa.id),
    obtenerProcesoCoactivoActivo(empresa.id),
  ]);
  return {
    ok: true,
    mensaje: 'Contraseña restablecida correctamente.',
    ...sesion({ ...actualizado, empresa, congelamiento, procesoCoactivo }),
  };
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
  registrarNuevoAcceso,
  solicitarRecuperacion,
  confirmarRecuperacion,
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
