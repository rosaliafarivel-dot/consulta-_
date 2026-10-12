const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/prisma-client');
const env = require('../../config/env');
const ApiError = require('../../utils/api-error');

async function iniciarSesion({ usuario, contrasena }) {
  const registro = await prisma.usuario.findUnique({
    where: { usuario },
    include: { rol: true, foto: { select: { actualizadoEn: true } } },
  });

  if (!registro || registro.estado !== 'activo') {
    throw new ApiError(401, 'credenciales_invalidas', 'Usuario o contraseña incorrectos');
  }

  const coincide = await bcrypt.compare(contrasena, registro.passwordHash);
  if (!coincide) {
    throw new ApiError(401, 'credenciales_invalidas', 'Usuario o contraseña incorrectos');
  }

  const token = jwt.sign(
    { sub: registro.id, rolId: registro.rolId, rolCodigo: registro.rol.codigo },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return { token, usuario: mapUsuario(registro), rol: mapRol(registro.rol) };
}

async function obtenerUsuarioActual(usuarioId) {
  const registro = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    include: { rol: true, foto: { select: { actualizadoEn: true } } },
  });
  if (!registro) {
    throw new ApiError(404, 'no_encontrado', 'Usuario no encontrado');
  }
  return { usuario: mapUsuario(registro), rol: mapRol(registro.rol) };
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
    srs_telefono: u.telefono ?? null,
    srs_cargo: u.cargo ?? null,
    srs_biografia: u.biografia ?? null,
    srs_tiene_foto: Boolean(u.foto),
    srs_foto_version: u.foto ? u.foto.actualizadoEn.getTime() : null,
  };
}

function mapRol(r) {
  return {
    rls_id: r.id,
    rls_nombre: r.nombre,
    rls_codigo: r.codigo,
    rls_descripcion: r.descripcion,
    rls_estado: r.estado,
  };
}

module.exports = { iniciarSesion, obtenerUsuarioActual };
