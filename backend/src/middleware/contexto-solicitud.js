const { AsyncLocalStorage } = require('async_hooks');

/**
 * Guarda la solicitud HTTP en curso para que la capa de servicios pueda saber quién la hizo y desde qué IP
 * sin tener que pasar `req` por todas las funciones (lo usa la bitácora de almacenes). Se monta una sola vez
 * en app.js, antes de los routers; `authJwt` rellena `req.usuario` más adelante sobre el mismo objeto.
 */
const almacen = new AsyncLocalStorage();

function contextoSolicitud(req, res, next) {
  return conSolicitud(req, next);
}

// EventEmitter ejecuta sus callbacks en el contexto de quien emite el evento.
// Reentrar explícitamente para tareas de finish/close, incluso fuera del router.
function conSolicitud(req, ejecutar) {
  return almacen.run({ req }, ejecutar);
}

/** Quién y desde dónde, en este instante. Fuera de una solicitud (scripts, seed) devuelve valores vacíos. */
function actorActual() {
  const req = almacen.getStore()?.req;
  return { usuarioId: req?.usuario?.id ?? null, ip: req?.ip ?? '' };
}

function solicitudActual() {
  return almacen.getStore()?.req ?? null;
}

module.exports = { contextoSolicitud, actorActual, solicitudActual, conSolicitud };
