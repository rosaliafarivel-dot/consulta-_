const { AsyncLocalStorage } = require('async_hooks');
const { solicitudActual } = require('./contexto-solicitud');
const ApiError = require('../utils/api-error');
const autorizacion = new AsyncLocalStorage();

/** Conservar FOR UPDATE sin permitir que SQL crudo eluda el filtro de sede. */
async function sqlDeRegistro(db, modelo, where, ejecutar) {
  if (!solicitudActual()) return ejecutar();
  const fila = await db[modelo].findUnique({ where, select: { id: true } });
  if (!fila) throw new ApiError(404, 'registro_no_encontrado', 'El registro no existe en la sede de la sesión');
  // PrismaPromise es diferida: consumirla dentro del contexto autorizado.
  return autorizacion.run(true, async () => await ejecutar());
}

const sqlAutorizado = () => autorizacion.getStore() === true;
module.exports = { sqlDeRegistro, sqlAutorizado };
