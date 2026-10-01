const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.usuario.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapUsuario);
}

async function crear({ srs_nombre, srs_apellido, srs_email, srs_usuario, srs_contrasena, srs_rol_id, srs_establecimiento_id, srs_estado }) {
  const existente = await prisma.usuario.findFirst({ where: { OR: [{ usuario: srs_usuario }, { email: srs_email }] } });
  if (existente) {
    throw new ApiError(409, 'usuario_duplicado', 'Ya existe un usuario con ese nombre de usuario o email');
  }

  const passwordHash = await bcrypt.hash(srs_contrasena, 10);
  const creado = await prisma.usuario.create({
    data: {
      nombre: srs_nombre,
      apellido: srs_apellido,
      email: srs_email,
      usuario: srs_usuario,
      passwordHash,
      rolId: srs_rol_id,
      establecimientoId: srs_establecimiento_id ?? null,
      estado: srs_estado ?? 'activo',
    },
  });
  return mapUsuario(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.usuario.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'usuario_no_encontrado', 'El usuario no existe');
  }

  const data = {};
  if (datos.srs_nombre !== undefined) data.nombre = datos.srs_nombre;
  if (datos.srs_apellido !== undefined) data.apellido = datos.srs_apellido;
  if (datos.srs_email !== undefined) data.email = datos.srs_email;
  if (datos.srs_usuario !== undefined) data.usuario = datos.srs_usuario;
  if (datos.srs_rol_id !== undefined) data.rolId = datos.srs_rol_id;
  if (datos.srs_establecimiento_id !== undefined) data.establecimientoId = datos.srs_establecimiento_id;
  if (datos.srs_estado !== undefined) data.estado = datos.srs_estado;
  if (datos.srs_contrasena) data.passwordHash = await bcrypt.hash(datos.srs_contrasena, 10);

  const actualizado = await prisma.usuario.update({ where: { id: Number(id) }, data });
  return mapUsuario(actualizado);
}

function mapUsuario(u) {
  return {
    srs_id: u.id,
    srs_nombre: u.nombre,
    srs_apellido: u.apellido,
    srs_email: u.email,
    srs_usuario: u.usuario,
    srs_rol_id: u.rolId,
    srs_establecimiento_id: u.establecimientoId,
    srs_estado: u.estado,
    srs_creado_en: u.creadoEn.toISOString(),
  };
}

module.exports = { listar, crear, actualizar };
