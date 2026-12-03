const prisma = require('../config/prisma-client');

/**
 * Auditoría a nivel de campo para el módulo de afiliación.
 *
 * El middleware genérico de `middleware/auditoria.js` registra "hubo un PUT a
 * /api/x" con granularidad de día; para seguridad social hace falta saber qué
 * campo cambió, de qué valor a cuál y con qué respaldo. Por eso esto escribe en
 * `auditoria_afiliacion` y no en `eventos_trazabilidad`.
 */

const serializar = (valor) => {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor);
};

// authJwt solo deja { id, rolId, rolCodigo } en req.usuario, así que el nombre
// para mostrar se resuelve aquí y se cachea por proceso.
const nombresPorId = new Map();

async function actorDe(req) {
  const usuarioId = req?.usuario?.id ?? null;
  if (usuarioId == null) return { usuarioId: null, usuario: 'sistema' };

  if (!nombresPorId.has(usuarioId)) {
    const u = await prisma.usuario.findUnique({ where: { id: usuarioId } }).catch(() => null);
    nombresPorId.set(usuarioId, u ? u.usuario : `usuario#${usuarioId}`);
  }
  return { usuarioId, usuario: nombresPorId.get(usuarioId) };
}

/** Registra una operación sin diff de campos (alta, baja, cierre). */
async function registrar(req, { operacion, entidad, entidadId, motivo, documentoRespaldoId, campo, valorAnterior, valorNuevo }, db = prisma) {
  const { usuarioId, usuario } = await actorDe(req);
  await db.auditoriaAfiliacion.create({
    data: {
      usuarioId,
      usuario,
      operacion,
      entidad,
      entidadId,
      campo: campo ?? null,
      valorAnterior: serializar(valorAnterior),
      valorNuevo: serializar(valorNuevo),
      motivo: motivo ?? null,
      documentoRespaldoId: documentoRespaldoId ?? null,
    },
  });
}

/**
 * Compara antes/después y deja una fila por campo modificado. Si nada cambió no
 * escribe nada, para que la auditoría no se llene de ruido.
 */
async function registrarCambios(req, { entidad, entidadId, antes, despues, motivo, documentoRespaldoId }, db = prisma) {
  const campos = Object.keys(despues).filter((c) => serializar(antes[c]) !== serializar(despues[c]));
  if (!campos.length) return 0;

  const { usuarioId, usuario } = await actorDe(req);
  await db.auditoriaAfiliacion.createMany({
    data: campos.map((campo) => ({
      usuarioId,
      usuario,
      operacion: 'ACTUALIZACION',
      entidad,
      entidadId,
      campo,
      valorAnterior: serializar(antes[campo]),
      valorNuevo: serializar(despues[campo]),
      motivo: motivo ?? null,
      documentoRespaldoId: documentoRespaldoId ?? null,
    })),
  });
  return campos.length;
}

async function historial({ entidad, entidadId }) {
  const { solicitudActual } = require('../middleware/contexto-solicitud');
  if (solicitudActual()) {
    const modelos = { persona: 'persona', afiliacion: 'afiliacion', relacion_familiar: 'relacionFamiliar', baja: 'baja' };
    const modelo = modelos[entidad];
    if (!modelo || !await prisma[modelo].findUnique({ where: { id: Number(entidadId) }, select: { id: true } })) {
      const ApiError = require('./api-error');
      throw new ApiError(404, 'registro_no_encontrado', 'El registro no existe en la sede de la sesión');
    }
  }
  return prisma.auditoriaAfiliacion.findMany({
    where: { entidad, entidadId: Number(entidadId) },
    orderBy: { fechaHora: 'desc' },
  });
}

module.exports = { registrar, registrarCambios, historial };
