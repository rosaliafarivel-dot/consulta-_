const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { fechaHora } = require('./farmadoc.util');

const mapNotificacion = (n) => ({
  fdn_id: n.id,
  fdn_tipo: n.tipo,
  fdn_mensaje: n.mensaje,
  fdn_url_destino: n.urlDestino,
  fdn_leida: n.leida,
  fdn_creado_en: fechaHora(n.creadoEn),
});

/**
 * Crea una notificación. Las automáticas (con `tipo` + período) se deduplican por
 * usuario gracias a la restricción única: si el job corre varios días seguidos no
 * genera repetidas. Devuelve true si se insertó una fila nueva, false si ya existía.
 */
async function crearNotificacion({ usuarioId, mensaje, urlDestino = null, tipo = null, periodoMes = null, periodoAnio = null, sedeId }, db = prisma) {
  const r = await db.farmadocNotificacion.createMany({
    data: [{ usuarioId, mensaje, urlDestino, tipo, periodoMes, periodoAnio, ...(sedeId ? { sedeId } : {}) }],
    skipDuplicates: true,
  });
  return r.count > 0;
}

async function listar(usuarioId, { soloNoLeidas = false, limite = 50 } = {}) {
  const take = Math.min(Math.max(Number(limite) || 50, 1), 200);
  const where = { usuarioId, ...(soloNoLeidas ? { leida: false } : {}) };
  const [filas, noLeidas] = await Promise.all([
    prisma.farmadocNotificacion.findMany({ where, orderBy: { creadoEn: 'desc' }, take }),
    prisma.farmadocNotificacion.count({ where: { usuarioId, leida: false } }),
  ]);
  return { no_leidas: noLeidas, notificaciones: filas.map(mapNotificacion) };
}

/** Datos de la campana: contador + últimas 5 no leídas. */
async function resumen(usuarioId) {
  const [total, ultimas] = await Promise.all([
    prisma.farmadocNotificacion.count({ where: { usuarioId, leida: false } }),
    prisma.farmadocNotificacion.findMany({ where: { usuarioId, leida: false }, orderBy: { creadoEn: 'desc' }, take: 5 }),
  ]);
  return { no_leidas: total, ultimas: ultimas.map(mapNotificacion) };
}

async function marcarLeida(usuarioId, idRaw) {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'datos_invalidos', 'Notificación inválida.');
  // Sólo puede marcar las propias.
  const r = await prisma.farmadocNotificacion.updateMany({ where: { id, usuarioId }, data: { leida: true } });
  if (r.count === 0) throw new ApiError(404, 'no_encontrado', 'La notificación no existe.');
  return { fdn_id: id, fdn_leida: true };
}

async function marcarTodasLeidas(usuarioId) {
  const r = await prisma.farmadocNotificacion.updateMany({ where: { usuarioId, leida: false }, data: { leida: true } });
  return { marcadas: r.count };
}

module.exports = { crearNotificacion, listar, resumen, marcarLeida, marcarTodasLeidas, mapNotificacion };
