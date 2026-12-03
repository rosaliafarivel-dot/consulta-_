const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/prisma-client');
const env = require('../../config/env');
const ApiError = require('../../utils/api-error');
const principalLocal = require('../../config/servidor-principal-local');

async function iniciarSesion({ usuario, contrasena, establecimientoId }) {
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

  // La sede de sesión debe ser la elegida expresamente por el cliente, nunca
  // la sede histórica del usuario (podría mostrar datos bajo otro encabezado).
  const sedeId = Number(establecimientoId);
  const esPrincipal = sedeId === principalLocal.ID_PRINCIPAL_LOCAL;
  if (!Number.isSafeInteger(sedeId) || (sedeId < 1 && !esPrincipal)) {
    throw new ApiError(400, 'sede_requerida', 'Seleccione un establecimiento para iniciar sesión');
  }
  if (esPrincipal && (!principalLocal.habilitado() || registro.rol.codigo !== 'admin')) {
    throw new ApiError(403, 'principal_local_no_autorizado', 'Servidor principal requiere una cuenta administradora y estar habilitado en este servidor');
  }
  const sede = esPrincipal ? principalLocal.opcionPrincipal() : await prisma.establecimiento.findUnique({ where: { id: sedeId } });
  if (!esPrincipal && (!sede || sede.estado !== 'activo')) {
    throw new ApiError(400, 'sede_invalida', 'El establecimiento seleccionado no está activo');
  }

  const token = jwt.sign(
    { sub: registro.id, rolId: registro.rolId, rolCodigo: registro.rol.codigo, establecimientoId: sedeId,
      ...(esPrincipal ? { alcanceDatos: 'global_local' } : {}) },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return { token, usuario: mapUsuario(registro), rol: mapRol(registro.rol), establecimientoId: sedeId,
    alcanceDatos: esPrincipal ? 'global_local' : 'sede', soloLectura: false };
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
