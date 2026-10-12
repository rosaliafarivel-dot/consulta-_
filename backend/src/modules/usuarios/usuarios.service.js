const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { detectarMimeImagen } = require('../../utils/imagen');
const reglas = require('../../utils/usuarios');

/** Tope del servidor para la foto de perfil; el cliente la entrega ya recortada y reducida. */
const MAX_FOTO_BYTES = 2 * 1024 * 1024;

const INCLUDE = {
  rol: { select: { nombre: true, codigo: true } },
  foto: { select: { actualizadoEn: true } },
  zonas: { select: { zonaId: true } },
  _count: { select: { modulosPersonalizados: true } },
};

function mapUsuario(u) {
  return {
    srs_id: u.id,
    srs_nombre: u.nombre,
    srs_apellido: u.apellido,
    srs_email: u.email,
    srs_usuario: u.usuario,
    srs_rol_id: u.rolId,
    srs_rol_nombre: u.rol?.nombre ?? null,
    srs_rol_codigo: u.rol?.codigo ?? null,
    srs_establecimiento_id: u.establecimientoId,
    srs_estado: u.estado,
    srs_creado_en: u.creadoEn.toISOString(),
    srs_telefono: u.telefono ?? null,
    srs_cargo: u.cargo ?? null,
    srs_biografia: u.biografia ?? null,
    srs_tiene_foto: Boolean(u.foto),
    /** Cambia con cada foto nueva: el cliente lo usa para no mostrar una foto vieja en caché. */
    srs_foto_version: u.foto ? u.foto.actualizadoEn.getTime() : null,
    srs_zonas_ids: (u.zonas ?? []).map((z) => z.zonaId).sort((a, b) => a - b),
    srs_excepciones_modulos: u._count?.modulosPersonalizados ?? 0,
  };
}

function idValido(valor, etiqueta = 'usuario') {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'id_invalido', `El id del ${etiqueta} no es válido`);
  return id;
}

async function cargar(id, db = prisma) {
  const u = await db.usuario.findUnique({ where: { id: idValido(id) }, include: INCLUDE });
  if (!u) throw new ApiError(404, 'usuario_no_encontrado', 'El usuario no existe');
  return u;
}

function exigirDatosValidos(datos, opciones) {
  const errores = reglas.validarUsuario(datos, opciones);
  if (errores.length) throw new ApiError(400, 'datos_invalidos', errores.join('. '));
}

async function exigirRol(rolId) {
  const rol = await prisma.rol.findUnique({ where: { id: Number(rolId) } });
  if (!rol) throw new ApiError(400, 'rol_invalido', 'El rol indicado no existe');
  return rol;
}

/** Usuario o email ya tomados por otra persona (sin distinguir mayúsculas). */
async function exigirUnicos({ usuario, email }, excluirId) {
  const or = [];
  if (usuario !== undefined) or.push({ usuario: { equals: usuario, mode: 'insensitive' } });
  if (email !== undefined) or.push({ email: { equals: email, mode: 'insensitive' } });
  if (!or.length) return;
  const repetido = await prisma.usuario.findFirst({
    where: { OR: or, ...(excluirId ? { id: { not: excluirId } } : {}) },
    select: { usuario: true },
  });
  if (repetido) throw new ApiError(409, 'usuario_duplicado', 'Ya existe un usuario con ese nombre de usuario o email');
}

/** El sistema no puede quedarse sin ningún administrador activo. */
async function exigirOtroAdminActivo(excluirId) {
  const otros = await prisma.usuario.count({
    where: { id: { not: excluirId }, estado: 'activo', rol: { codigo: reglas.ROL_ADMIN } },
  });
  if (otros === 0) {
    throw new ApiError(409, 'ultimo_admin', 'Es el único administrador activo: no se puede desactivar ni quitarle el rol');
  }
}

async function exigirZonasExisten(ids) {
  if (!ids.length) return;
  const existentes = await prisma.activoZona.count({ where: { id: { in: ids } } });
  if (existentes !== ids.length) throw new ApiError(400, 'zona_invalida', 'Alguna de las zonas indicadas no existe');
}

function idsDe(valores, etiqueta) {
  try {
    return reglas.normalizarIds(valores, etiqueta);
  } catch (err) {
    throw new ApiError(400, 'datos_invalidos', err.message);
  }
}

// ── Consulta ─────────────────────────────────────────────────────────

async function listar() {
  const registros = await prisma.usuario.findMany({ orderBy: { id: 'asc' }, include: INCLUDE });
  return registros.map(mapUsuario);
}

async function obtener(id) {
  return mapUsuario(await cargar(id));
}

// ── Alta y edición ───────────────────────────────────────────────────

async function crear(datos = {}) {
  exigirDatosValidos(datos);
  const nombre = datos.srs_nombre.trim();
  const apellido = datos.srs_apellido.trim();
  const email = datos.srs_email.trim();
  const usuario = datos.srs_usuario.trim();
  const zonaIds = datos.srs_zonas_ids === undefined ? [] : idsDe(datos.srs_zonas_ids, 'zonas');

  await exigirRol(datos.srs_rol_id);
  await exigirUnicos({ usuario, email });
  await exigirZonasExisten(zonaIds);

  const creado = await prisma.usuario.create({
    data: {
      nombre,
      apellido,
      email,
      usuario,
      passwordHash: await bcrypt.hash(datos.srs_contrasena, 10),
      rolId: Number(datos.srs_rol_id),
      establecimientoId: datos.srs_establecimiento_id ?? null,
      estado: datos.srs_estado ?? 'activo',
      telefono: reglas.textoOpcional(datos.srs_telefono) ?? null,
      cargo: reglas.textoOpcional(datos.srs_cargo) ?? null,
      biografia: reglas.textoOpcional(datos.srs_biografia) ?? null,
      zonas: { create: zonaIds.map((zonaId) => ({ zonaId })) },
    },
    include: INCLUDE,
  });
  return mapUsuario(creado);
}

async function actualizar(id, datos = {}, actor = {}) {
  const existente = await cargar(id);
  // Un usuario o email heredado con otro formato no debe impedir editar el resto de sus datos:
  // el formato sólo se exige cuando el valor cambia.
  const aValidar = { ...datos };
  if (typeof aValidar.srs_usuario === 'string' && aValidar.srs_usuario.trim() === existente.usuario) delete aValidar.srs_usuario;
  if (typeof aValidar.srs_email === 'string' && aValidar.srs_email.trim() === existente.email) delete aValidar.srs_email;
  exigirDatosValidos(aValidar, { parcial: true });

  const data = {};
  if (datos.srs_nombre !== undefined) data.nombre = datos.srs_nombre.trim();
  if (datos.srs_apellido !== undefined) data.apellido = datos.srs_apellido.trim();
  if (datos.srs_email !== undefined) data.email = datos.srs_email.trim();
  if (datos.srs_usuario !== undefined) data.usuario = datos.srs_usuario.trim();
  if (datos.srs_establecimiento_id !== undefined) data.establecimientoId = datos.srs_establecimiento_id;
  if (datos.srs_contrasena) data.passwordHash = await bcrypt.hash(datos.srs_contrasena, 10);
  if (datos.srs_telefono !== undefined) data.telefono = reglas.textoOpcional(datos.srs_telefono);
  if (datos.srs_cargo !== undefined) data.cargo = reglas.textoOpcional(datos.srs_cargo);
  if (datos.srs_biografia !== undefined) data.biografia = reglas.textoOpcional(datos.srs_biografia);

  const rolCambia = datos.srs_rol_id !== undefined && Number(datos.srs_rol_id) !== existente.rolId;
  const estadoCambia = datos.srs_estado !== undefined && datos.srs_estado !== existente.estado;

  let rolNuevo = existente.rol;
  if (rolCambia) {
    rolNuevo = await exigirRol(datos.srs_rol_id);
    data.rolId = rolNuevo.id;
  }
  if (estadoCambia) data.estado = datos.srs_estado;

  if (existente.id === actor.id) {
    if (rolCambia) throw new ApiError(409, 'accion_no_permitida', 'No puede cambiar su propio rol');
    if (estadoCambia && datos.srs_estado === 'inactivo') throw new ApiError(409, 'accion_no_permitida', 'No puede desactivar su propio usuario');
  }
  const eraAdminActivo = existente.rol.codigo === reglas.ROL_ADMIN && existente.estado === 'activo';
  const seguiraAdminActivo = rolNuevo.codigo === reglas.ROL_ADMIN && (data.estado ?? existente.estado) === 'activo';
  if (eraAdminActivo && !seguiraAdminActivo) await exigirOtroAdminActivo(existente.id);

  await exigirUnicos(
    {
      usuario: data.usuario !== undefined && data.usuario !== existente.usuario ? data.usuario : undefined,
      email: data.email !== undefined && data.email !== existente.email ? data.email : undefined,
    },
    existente.id,
  );

  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length) await tx.usuario.update({ where: { id: existente.id }, data });
    if (rolCambia) await descartarExcepcionesRedundantes(tx, existente.id, rolNuevo.id);
  });
  return mapUsuario(await cargar(existente.id));
}

// ── Perfil propio ────────────────────────────────────────────────────

async function obtenerPerfil(id) {
  return mapUsuario(await cargar(id));
}

/**
 * Lo que cada usuario puede cambiar de sí mismo: nombre, apellido, email, teléfono y presentación.
 * Su rol, su estado, su cargo y su usuario de acceso los administra un administrador; si vienen en
 * la petición se ignoran (no se rechaza, para que el formulario pueda enviar el objeto completo).
 */
async function actualizarPerfil(id, datos = {}) {
  const existente = await cargar(id);
  const permitidos = {};
  for (const campo of reglas.CAMPOS_PERFIL_PROPIO) {
    if (datos[campo] !== undefined) permitidos[campo] = datos[campo];
  }
  // Un email heredado con otro formato no impide editar el resto: sólo se valida si cambia.
  if (typeof permitidos.srs_email === 'string' && permitidos.srs_email.trim() === existente.email) delete permitidos.srs_email;
  exigirDatosValidos(permitidos, { parcial: true });

  const data = {};
  if (permitidos.srs_nombre !== undefined) data.nombre = permitidos.srs_nombre.trim();
  if (permitidos.srs_apellido !== undefined) data.apellido = permitidos.srs_apellido.trim();
  if (permitidos.srs_email !== undefined) data.email = permitidos.srs_email.trim();
  if (permitidos.srs_telefono !== undefined) data.telefono = reglas.textoOpcional(permitidos.srs_telefono);
  if (permitidos.srs_biografia !== undefined) data.biografia = reglas.textoOpcional(permitidos.srs_biografia);

  if (data.email !== undefined && data.email !== existente.email) await exigirUnicos({ email: data.email }, existente.id);
  if (Object.keys(data).length) await prisma.usuario.update({ where: { id: existente.id }, data });
  return mapUsuario(await cargar(existente.id));
}

/** Cambio de contraseña propio: exige la actual, para que una sesión abierta no baste para robar la cuenta. */
async function cambiarContrasena(id, { contrasenaActual, contrasenaNueva } = {}) {
  const u = await cargar(id);
  const error = reglas.validarCambioContrasena({ actual: contrasenaActual, nueva: contrasenaNueva });
  if (error) throw new ApiError(400, 'datos_invalidos', error);
  const coincide = await bcrypt.compare(String(contrasenaActual), u.passwordHash);
  if (!coincide) throw new ApiError(403, 'contrasena_incorrecta', 'La contraseña actual no es correcta');
  await prisma.usuario.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(contrasenaNueva, 10) } });
  return { ok: true };
}

// ── Zonas de activos fijos ───────────────────────────────────────────

async function obtenerZonas(id) {
  const u = await cargar(id);
  return { zonaIds: mapUsuario(u).srs_zonas_ids };
}

/** Reemplaza las zonas del usuario por las indicadas (lista vacía = sin zonas asignadas). */
async function asignarZonas(id, zonaIdsCrudos) {
  const u = await cargar(id);
  const zonaIds = idsDe(zonaIdsCrudos, 'zonas');
  await exigirZonasExisten(zonaIds);
  await prisma.$transaction([
    prisma.usuarioZona.deleteMany({ where: { usuarioId: u.id } }),
    ...(zonaIds.length ? [prisma.usuarioZona.createMany({ data: zonaIds.map((zonaId) => ({ usuarioId: u.id, zonaId })) })] : []),
  ]);
  return { zonaIds: [...zonaIds].sort((a, b) => a - b) };
}

// ── Permisos (módulos) ───────────────────────────────────────────────

async function cargarModulos(db = prisma) {
  const modulos = await db.modulo.findMany({ where: { activo: true }, orderBy: { orden: 'asc' }, include: { moduloRoles: true } });
  return modulos.map((m) => ({ ...m, rolIds: m.moduloRoles.map((r) => r.rolId) }));
}

async function descartarExcepcionesRedundantes(db, usuarioId, rolId) {
  const [modulos, excepciones] = await Promise.all([
    cargarModulos(db),
    db.usuarioModulo.findMany({ where: { usuarioId } }),
  ]);
  const necesarias = new Set(
    reglas.excepcionesNecesarias({
      rolId,
      modulos,
      solicitadas: excepciones.filter((e) => modulos.some((m) => m.id === e.moduloId)).map((e) => ({ moduloId: e.moduloId, permitido: e.permitido })),
    }).map((e) => e.moduloId),
  );
  const sobran = excepciones.filter((e) => !necesarias.has(e.moduloId)).map((e) => e.id);
  if (sobran.length) await db.usuarioModulo.deleteMany({ where: { id: { in: sobran } } });
}

async function obtenerPermisos(id) {
  const u = await cargar(id);
  const [modulos, excepciones] = await Promise.all([cargarModulos(), prisma.usuarioModulo.findMany({ where: { usuarioId: u.id } })]);
  const efectivos = reglas.modulosEfectivos({ rolId: u.rolId, modulos, excepciones });
  const porId = new Map(modulos.map((m) => [m.id, m]));
  return {
    rolId: u.rolId,
    rolNombre: u.rol.nombre,
    modulos: efectivos.map((e) => {
      const m = porId.get(e.moduloId);
      return {
        mdl_id: m.id,
        mdl_nombre: m.nombre,
        mdl_grupo: m.grupo,
        mdl_icono: m.icono,
        del_rol: e.delRol,
        excepcion: e.excepcion,
        efectivo: e.efectivo,
      };
    }),
  };
}

/**
 * Guarda las excepciones del usuario: `excepciones` es la lista completa de las que debe tener
 * ([{ moduloId, permitido }]); las que no estén, se quitan y vuelve a valer lo del rol.
 */
async function guardarPermisos(id, excepciones, actor = {}) {
  const u = await cargar(id);
  if (!Array.isArray(excepciones)) throw new ApiError(400, 'datos_invalidos', 'excepciones debe ser una lista');
  const modulos = await cargarModulos();

  let necesarias;
  try {
    necesarias = reglas.excepcionesNecesarias({ rolId: u.rolId, modulos, solicitadas: excepciones });
  } catch (err) {
    throw new ApiError(400, 'datos_invalidos', err.message);
  }
  const quitaSeguridad = necesarias.some((e) => e.moduloId === reglas.MODULO_SEGURIDAD_ID && e.permitido === false);
  if (quitaSeguridad && (u.rol.codigo === reglas.ROL_ADMIN || u.id === actor.id)) {
    throw new ApiError(409, 'accion_no_permitida', 'No se puede quitar el módulo Seguridad a un administrador ni a uno mismo');
  }

  await prisma.$transaction([
    prisma.usuarioModulo.deleteMany({ where: { usuarioId: u.id } }),
    ...(necesarias.length ? [prisma.usuarioModulo.createMany({ data: necesarias.map((e) => ({ usuarioId: u.id, moduloId: e.moduloId, permitido: e.permitido })) })] : []),
  ]);
  return obtenerPermisos(u.id);
}

/** Excepciones del propio usuario, para que el menú las aplique sobre lo que le da su rol. */
async function misAccesos(usuarioId) {
  const filas = await prisma.usuarioModulo.findMany({ where: { usuarioId: Number(usuarioId) } });
  return {
    permitidos: filas.filter((f) => f.permitido).map((f) => f.moduloId),
    denegados: filas.filter((f) => !f.permitido).map((f) => f.moduloId),
  };
}

// ── Foto de perfil ───────────────────────────────────────────────────

async function obtenerFoto(id) {
  const foto = await prisma.usuarioFoto.findUnique({ where: { usuarioId: idValido(id) } });
  if (!foto) throw new ApiError(404, 'sin_foto', 'El usuario no tiene foto');
  return { mime: foto.mime, datos: Buffer.from(foto.datos), actualizadoEn: foto.actualizadoEn };
}

async function guardarFoto(id, buffer) {
  const usuarioId = idValido(id);
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ApiError(400, 'foto_requerida', 'Falta el archivo de la foto');
  if (buffer.length > MAX_FOTO_BYTES) throw new ApiError(413, 'foto_muy_grande', 'La foto pesa más de 2 MB');
  // El formato se reconoce por los bytes, no por el Content-Type que declare quien sube el archivo.
  const mime = detectarMimeImagen(buffer);
  if (!mime) throw new ApiError(415, 'formato_no_soportado', 'La foto debe ser JPEG, PNG o WebP');
  await cargar(usuarioId);
  const foto = await prisma.usuarioFoto.upsert({
    where: { usuarioId },
    create: { usuarioId, mime, datos: buffer },
    update: { mime, datos: buffer },
  });
  return { srs_tiene_foto: true, srs_foto_version: foto.actualizadoEn.getTime() };
}

/** Quita la foto. Es idempotente: sin foto no es un error. */
async function eliminarFoto(id) {
  await prisma.usuarioFoto.deleteMany({ where: { usuarioId: idValido(id) } });
  return { srs_tiene_foto: false, srs_foto_version: null };
}

module.exports = {
  MAX_FOTO_BYTES,
  mapUsuario,
  listar,
  obtener,
  crear,
  actualizar,
  obtenerPerfil,
  actualizarPerfil,
  cambiarContrasena,
  obtenerZonas,
  asignarZonas,
  obtenerPermisos,
  guardarPermisos,
  misAccesos,
  obtenerFoto,
  guardarFoto,
  eliminarFoto,
};
