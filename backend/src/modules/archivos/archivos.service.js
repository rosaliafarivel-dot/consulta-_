const fs = require('fs');
const path = require('path');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { solicitudActual } = require('../../middleware/contexto-solicitud');
const { Prisma } = require('.prisma/integra-app-client');
const { campoSede } = require('../../middleware/sede-afiliacion');

const ENTIDADES_AFILIACION = {
  persona: 'persona', afiliacion: 'afiliacion', relacion_familiar: 'relacionFamiliar',
  documento_respaldo: 'documentoRespaldo', baja: 'baja',
  certificado_incapacidad: 'certificadoIncapacidad', validacion_identidad: 'validacionIdentidad',
};
// El adjunto es polimórfico: no hay una FK con la que Prisma pueda comprobar
// automáticamente su registro padre. Cubrir también Activos y los demás módulos.
for (const modelo of Prisma.dmmf.datamodel.models) {
  if (!campoSede(modelo.name) || !modelo.fields.some(f => f.name === 'id' && f.isId && f.type === 'Int')) continue;
  const delegado = modelo.name[0].toLowerCase() + modelo.name.slice(1);
  const alias = modelo.name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  for (const tipo of [alias, modelo.name.toLowerCase(), modelo.dbName]) {
    if (tipo) ENTIDADES_AFILIACION[tipo] = delegado;
  }
}

async function comprobarEntidad(entidadTipo, entidadId, desdeActivos) {
  const modelo = ENTIDADES_AFILIACION[entidadTipo];
  if (!solicitudActual() || !modelo) return;
  if (modelo === 'activoFijo' && !desdeActivos) {
    throw new ApiError(403, 'acceso_activos', 'Consulte o gestione las fotos desde Activos Fijos.');
  }
  if (!Number.isSafeInteger(Number(entidadId)) || Number(entidadId) < 1) {
    throw new ApiError(400, 'entidad_requerida', 'Seleccione el registro al que pertenece el archivo');
  }
  if (!await prisma[modelo].findUnique({ where: { id: Number(entidadId) }, select: { id: true } })) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo no existe en la sede de la sesión');
  }
}

const UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');

async function listar({ entidadTipo, entidadId }, desdeActivos = false) {
  const where = {};
  await comprobarEntidad(entidadTipo, entidadId, desdeActivos);
  if (solicitudActual() && !entidadTipo) {
    where.entidadTipo = { notIn: Object.keys(ENTIDADES_AFILIACION) };
  }
  if (entidadTipo) where.entidadTipo = entidadTipo;
  if (entidadId) where.entidadId = Number(entidadId);
  const registros = await prisma.archivoAdjunto.findMany({ where, orderBy: { id: 'asc' } });
  return registros.map(mapArchivo);
}

async function subir({ entidadTipo, entidadId, subidoPor, archivo }, desdeActivos = false) {
  if (!archivo) {
    throw new ApiError(400, 'datos_invalidos', 'Falta el archivo (campo "file")');
  }
  if (!entidadTipo || !entidadId) {
    throw new ApiError(400, 'datos_invalidos', 'entidadTipo y entidadId son requeridos');
  }
  try {
    await comprobarEntidad(entidadTipo, entidadId, desdeActivos);
  } catch (error) {
    if (archivo.path) await fs.promises.unlink(archivo.path).catch(() => {});
    throw error;
  }

  const creado = await prisma.archivoAdjunto.create({
    data: {
      entidadTipo,
      entidadId: Number(entidadId),
      nombre: archivo.originalname,
      ruta: archivo.filename,
      mime: archivo.mimetype,
      tamano: archivo.size,
      subidoPor: subidoPor ?? null,
    },
  });
  return mapArchivo(creado);
}

async function obtenerRuta(id, desdeActivos = false) {
  const registro = await prisma.archivoAdjunto.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo no existe');
  }
  await comprobarEntidad(registro.entidadTipo, registro.entidadId, desdeActivos);
  return { rutaAbsoluta: path.join(UPLOADS_DIR, registro.ruta), nombre: registro.nombre, mime: registro.mime };
}

async function eliminar(id, desdeActivos = false) {
  const registro = await prisma.archivoAdjunto.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo no existe');
  }
  await comprobarEntidad(registro.entidadTipo, registro.entidadId, desdeActivos);
  await prisma.archivoAdjunto.delete({ where: { id: Number(id) } });
  const rutaAbsoluta = path.join(UPLOADS_DIR, registro.ruta);
  fs.promises.unlink(rutaAbsoluta).catch(() => {});
}

function mapArchivo(a) {
  return {
    id: a.id,
    entidadTipo: a.entidadTipo,
    entidadId: a.entidadId,
    nombre: a.nombre,
    mime: a.mime,
    tamano: a.tamano,
    subidoPor: a.subidoPor,
    subidoEn: a.subidoEn.toISOString(),
  };
}

module.exports = { listar, subir, obtenerRuta, eliminar, UPLOADS_DIR };
