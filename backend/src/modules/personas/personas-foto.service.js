const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const { detectarMimeImagen } = require('../../utils/imagen');

/** Tope del servidor. El cliente entrega la foto ya recortada (decenas de KB); esto es solo una defensa. */
const MAX_BYTES = 2 * 1024 * 1024;

async function existePersona(personaId) {
  const persona = await prisma.persona.findUnique({ where: { id: personaId }, select: { id: true } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
}

const idValido = (valor) => {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'id_invalido', 'El id de la persona no es válido');
  return id;
};

/** Foto vigente: `{ mime, datos }`. 404 si la persona no tiene. */
async function obtener(personaIdCrudo) {
  const personaId = idValido(personaIdCrudo);
  const foto = await prisma.fotoPersona.findUnique({ where: { personaId } });
  if (!foto) throw new ApiError(404, 'sin_foto', 'La persona no tiene foto');
  return { mime: foto.mime, datos: Buffer.from(foto.datos), actualizadoEn: foto.actualizadoEn };
}

/** Guarda o reemplaza la foto. Una por persona: no se acumula historial de imágenes. */
async function guardar(req, personaIdCrudo, buffer) {
  const personaId = idValido(personaIdCrudo);

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'foto_requerida', 'Falta el archivo de la foto');
  }
  if (buffer.length > MAX_BYTES) {
    throw new ApiError(413, 'foto_muy_grande', 'La foto pesa más de 2 MB');
  }
  const mime = detectarMimeImagen(buffer);
  if (!mime) {
    throw new ApiError(415, 'formato_no_soportado', 'La foto debe ser JPEG, PNG o WebP');
  }
  await existePersona(personaId);

  const previa = await prisma.fotoPersona.findUnique({ where: { personaId }, select: { personaId: true } });
  await prisma.fotoPersona.upsert({
    where: { personaId },
    create: { personaId, mime, datos: buffer, actualizadoPor: req?.usuario?.id ?? null },
    update: { mime, datos: buffer, actualizadoPor: req?.usuario?.id ?? null },
  });

  // La imagen no se copia a la auditoría: solo queda constancia de que cambió y quién.
  await auditoria.registrar(req, {
    operacion: 'ACTUALIZACION',
    entidad: 'persona',
    entidadId: personaId,
    campo: 'foto',
    valorAnterior: previa ? 'con foto' : 'sin foto',
    valorNuevo: 'con foto',
  });
  return { personaId, mime, bytes: buffer.length };
}

/** Quita la foto. Es idempotente: sin foto no es un error. */
async function eliminar(req, personaIdCrudo) {
  const personaId = idValido(personaIdCrudo);
  const { count } = await prisma.fotoPersona.deleteMany({ where: { personaId } });
  if (count > 0) {
    await auditoria.registrar(req, {
      operacion: 'ACTUALIZACION',
      entidad: 'persona',
      entidadId: personaId,
      campo: 'foto',
      valorAnterior: 'con foto',
      valorNuevo: 'sin foto',
    });
  }
  return { eliminada: count > 0 };
}

module.exports = { obtener, guardar, eliminar, MAX_BYTES };
