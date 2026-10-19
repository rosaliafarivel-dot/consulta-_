const fs = require('fs');
const path = require('path');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');

async function listar({ entidadTipo, entidadId }) {
  const where = {};
  if (entidadTipo) where.entidadTipo = entidadTipo;
  if (entidadId) where.entidadId = Number(entidadId);
  const registros = await prisma.archivoAdjunto.findMany({ where, orderBy: { id: 'asc' } });
  return registros.map(mapArchivo);
}

async function subir({ entidadTipo, entidadId, subidoPor, archivo }) {
  if (!archivo) {
    throw new ApiError(400, 'datos_invalidos', 'Falta el archivo (campo "file")');
  }
  if (!entidadTipo || !entidadId) {
    throw new ApiError(400, 'datos_invalidos', 'entidadTipo y entidadId son requeridos');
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

async function obtenerRuta(id) {
  const registro = await prisma.archivoAdjunto.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo no existe');
  }
  return { rutaAbsoluta: path.join(UPLOADS_DIR, registro.ruta), nombre: registro.nombre, mime: registro.mime };
}

async function eliminar(id) {
  const registro = await prisma.archivoAdjunto.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo no existe');
  }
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
