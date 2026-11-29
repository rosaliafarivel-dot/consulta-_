const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { actorActual } = require('../../middleware/contexto-solicitud');

/**
 * Bitácora del módulo de Almacenes.
 *
 *  - `actor()` se llama AL INICIO de cada operación (antes de abrir la transacción) y devuelve quién la hace.
 *  - `registrar(db, …)` se llama DENTRO de la transacción de la operación, de modo que el registro y el cambio
 *    se guardan o se revierten juntos. Si no hay transacción (p. ej. un alta simple) se le pasa `prisma`.
 *  - La tabla es de solo-agregar (un trigger de PostgreSQL impide UPDATE y DELETE).
 */

const ORIGENES = ['integra', 'nsiaf'];
const MAX_POR_PAGINA = 5000; // el tope alto permite exportar a CSV el resultado de un filtro

const actor = () => actorActual();

async function nombreDe(db, usuarioId) {
  if (!usuarioId) return '';
  const u = await db.usuario.findUnique({ where: { id: Number(usuarioId) } });
  return u ? `${u.nombre} ${u.apellido}`.trim() : `usuario#${usuarioId}`;
}

/**
 * @param db   transacción (`tx`) o `prisma`
 * @param ev   { actor, usuario?, accion, entidad, entidadId?, documento?, almacenId?, resumen?, datos? }
 *             `accion` es «entidad.verbo» (p. ej. transferencia.despachar); `usuario` evita una consulta si ya se conoce.
 */
async function registrar(db, ev) {
  const a = ev.actor ?? {};
  const usuario = ev.usuario || await nombreDe(db, a.usuarioId) || 'sistema';
  return db.bitacoraAlmacen.create({
    data: {
      usuarioId: a.usuarioId ?? null,
      usuario,
      accion: ev.accion,
      entidad: ev.entidad,
      entidadId: ev.entidadId ?? null,
      documento: ev.documento ?? '',
      almacenId: ev.almacenId ?? null,
      resumen: ev.resumen ?? '',
      datos: ev.datos ?? undefined,
      origen: 'integra',
      ip: a.ip ?? '',
    },
  });
}

// ── Consulta ─────────────────────────────────────────────────────

/** Una fecha «día» (AAAA-MM-DD) interpretada en hora de Bolivia (UTC-4, sin horario de verano). */
function inicioDia(d) { return new Date(`${d}T00:00:00.000-04:00`); }
function finDia(d) { return new Date(`${d}T23:59:59.999-04:00`); }

function validarFecha(valor, nombre) {
  if (valor === undefined || valor === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor)) || Number.isNaN(inicioDia(valor).getTime())) {
    throw new ApiError(400, 'datos_invalidos', `${nombre} debe tener el formato AAAA-MM-DD`);
  }
  return String(valor);
}

function construirFiltro({ desde, hasta, usuario, accion, entidad, entidadId, almacenId, documento, origen, q }) {
  const d = validarFecha(desde, 'desde');
  const h = validarFecha(hasta, 'hasta');
  if (origen && !ORIGENES.includes(origen)) {
    throw new ApiError(400, 'datos_invalidos', `origen debe ser uno de: ${ORIGENES.join(', ')}`);
  }
  const where = {};
  if (d || h) {
    where.fecha = {};
    if (d) where.fecha.gte = inicioDia(d);
    if (h) where.fecha.lte = finDia(h);
  }
  if (usuario) where.usuario = { contains: String(usuario), mode: 'insensitive' };
  if (accion) where.accion = String(accion);
  if (entidad) where.entidad = String(entidad);
  if (entidadId) where.entidadId = Number(entidadId);
  if (almacenId) where.almacenId = Number(almacenId);
  if (documento) where.documento = { equals: String(documento), mode: 'insensitive' };
  if (origen) where.origen = origen;
  if (q) {
    where.OR = [
      { documento: { contains: String(q), mode: 'insensitive' } },
      { resumen: { contains: String(q), mode: 'insensitive' } },
      { usuario: { contains: String(q), mode: 'insensitive' } },
    ];
  }
  return where;
}

function mapEvento(e) {
  return {
    bta_id: e.id,
    bta_fecha: e.fecha.toISOString(),
    bta_usuario_id: e.usuarioId,
    bta_usuario: e.usuario,
    bta_accion: e.accion,
    bta_entidad: e.entidad,
    bta_entidad_id: e.entidadId,
    bta_documento: e.documento,
    bta_almacen_id: e.almacenId,
    bta_resumen: e.resumen,
    bta_datos: e.datos ?? null,
    bta_origen: e.origen,
    bta_ip: e.ip,
  };
}

async function listar(filtros = {}) {
  const where = construirFiltro(filtros);
  const tamano = Math.min(Math.max(parseInt(filtros.tamano, 10) || 50, 1), MAX_POR_PAGINA);
  const pagina = Math.max(parseInt(filtros.pagina, 10) || 1, 1);
  const [total, registros] = await Promise.all([
    prisma.bitacoraAlmacen.count({ where }),
    prisma.bitacoraAlmacen.findMany({ where, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * tamano, take: tamano }),
  ]);
  return { data: registros.map(mapEvento), total, pagina, tamano, paginas: Math.max(Math.ceil(total / tamano), 1) };
}

/** Valores disponibles para los filtros de la pantalla. */
async function filtros() {
  const [acciones, entidades, usuarios] = await Promise.all([
    prisma.bitacoraAlmacen.findMany({ distinct: ['accion'], select: { accion: true }, orderBy: { accion: 'asc' } }),
    prisma.bitacoraAlmacen.findMany({ distinct: ['entidad'], select: { entidad: true }, orderBy: { entidad: 'asc' } }),
    prisma.bitacoraAlmacen.findMany({ distinct: ['usuario'], select: { usuario: true }, orderBy: { usuario: 'asc' } }),
  ]);
  return {
    acciones: acciones.map((x) => x.accion),
    entidades: entidades.map((x) => x.entidad),
    usuarios: usuarios.map((x) => x.usuario).filter(Boolean),
    origenes: ORIGENES,
  };
}

module.exports = { actor, registrar, listar, filtros, construirFiltro, ORIGENES, MAX_POR_PAGINA };
