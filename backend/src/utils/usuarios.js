/**
 * Reglas de la gestión de usuarios: validación de datos, y cómo se combinan los módulos que da el
 * rol con las excepciones por usuario. Viven acá, separadas de la base, para poder leerlas y
 * probarlas sin Prisma; el service decide cuándo aplicarlas.
 */

const ROL_ADMIN = 'admin';
const ESTADOS = ['activo', 'inactivo'];
/** Módulo «Seguridad»: quien administra el sistema no puede quedarse sin él. */
const MODULO_SEGURIDAD_ID = 1;

const MIN_CONTRASENA = 8;
const REGEX_USUARIO = /^[A-Za-z0-9._-]{3,40}$/;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_TELEFONO = /^[0-9+()\-\s]{6,20}$/;
const MAX_CARGO = 80;
const MAX_BIOGRAFIA = 300;

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * Valida los datos de un usuario. Con `parcial` (edición) sólo mira los campos que vienen; sin él
 * (alta) exige todos. Devuelve la lista de errores (vacía si todo está bien).
 */
function validarUsuario(datos = {}, { parcial = false } = {}) {
  const errores = [];
  const viene = (campo) => datos[campo] !== undefined;

  for (const [campo, etiqueta] of [['srs_nombre', 'nombre'], ['srs_apellido', 'apellido']]) {
    if (!parcial || viene(campo)) {
      const v = texto(datos[campo]);
      if (!v) errores.push(`El ${etiqueta} es requerido`);
      else if (v.length > 60) errores.push(`El ${etiqueta} no puede pasar de 60 caracteres`);
    }
  }
  if (!parcial || viene('srs_email')) {
    const v = texto(datos.srs_email);
    if (!v) errores.push('El email es requerido');
    else if (!REGEX_EMAIL.test(v) || v.length > 120) errores.push('El email no es válido');
  }
  if (!parcial || viene('srs_usuario')) {
    const v = texto(datos.srs_usuario);
    if (!v) errores.push('El nombre de usuario es requerido');
    else if (!REGEX_USUARIO.test(v)) {
      errores.push('El nombre de usuario debe tener entre 3 y 40 caracteres: letras, números, punto, guion o guion bajo');
    }
  }
  if (!parcial && !datos.srs_contrasena) errores.push('La contraseña es requerida');
  if (datos.srs_contrasena !== undefined && datos.srs_contrasena !== '' && datos.srs_contrasena !== null) {
    const e = errorContrasena(datos.srs_contrasena);
    if (e) errores.push(e);
  }
  if (!parcial || viene('srs_rol_id')) {
    const rol = Number(datos.srs_rol_id);
    if (!Number.isInteger(rol) || rol <= 0) errores.push('El rol es requerido');
  }
  if (viene('srs_estado') && !ESTADOS.includes(datos.srs_estado)) errores.push('El estado debe ser activo o inactivo');
  errores.push(...erroresDatosPerfil(datos));
  return errores;
}

/** Valida los campos opcionales de perfil que vengan (vacío o null = se borra el dato). */
function erroresDatosPerfil(datos = {}) {
  const errores = [];
  const viene = (campo) => datos[campo] !== undefined && datos[campo] !== null && datos[campo] !== '';
  if (datos.srs_telefono !== undefined && viene('srs_telefono')) {
    if (typeof datos.srs_telefono !== 'string' || !REGEX_TELEFONO.test(datos.srs_telefono.trim())) {
      errores.push('El teléfono no es válido (6 a 20 caracteres: números, +, espacios, guiones o paréntesis)');
    }
  }
  if (datos.srs_cargo !== undefined && viene('srs_cargo')) {
    if (typeof datos.srs_cargo !== 'string' || datos.srs_cargo.trim().length > MAX_CARGO) {
      errores.push(`El cargo no puede pasar de ${MAX_CARGO} caracteres`);
    }
  }
  if (datos.srs_biografia !== undefined && viene('srs_biografia')) {
    if (typeof datos.srs_biografia !== 'string' || datos.srs_biografia.trim().length > MAX_BIOGRAFIA) {
      errores.push(`La presentación no puede pasar de ${MAX_BIOGRAFIA} caracteres`);
    }
  }
  return errores;
}

/** Campos de perfil que puede cambiar el propio usuario (el cargo y el rol los asigna un administrador). */
const CAMPOS_PERFIL_PROPIO = ['srs_nombre', 'srs_apellido', 'srs_email', 'srs_telefono', 'srs_biografia'];

/** Texto opcional normalizado: vacío o sólo espacios = null (se borra el dato). */
function textoOpcional(valor) {
  if (valor === undefined) return undefined;
  const v = texto(valor);
  return v === '' ? null : v;
}

/** Validación del cambio de contraseña propio: pide la actual y que la nueva sea distinta y válida. */
function validarCambioContrasena({ actual, nueva } = {}) {
  if (!actual) return 'Debe indicar su contraseña actual';
  const e = errorContrasena(nueva);
  if (e) return e;
  if (actual === nueva) return 'La contraseña nueva debe ser distinta de la actual';
  return null;
}

function errorContrasena(contrasena) {
  if (typeof contrasena !== 'string' || contrasena.length < MIN_CONTRASENA) {
    return `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`;
  }
  if (contrasena.length > 72) return 'La contraseña no puede pasar de 72 caracteres'; // límite de bcrypt
  return null;
}

/** Ids enteros positivos y sin repetir; lanza si algún valor no lo es. */
function normalizarIds(valores, etiqueta = 'id') {
  if (!Array.isArray(valores)) throw new TypeError(`Se esperaba una lista de ${etiqueta}`);
  const ids = valores.map(Number);
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw new TypeError(`La lista de ${etiqueta} tiene valores inválidos`);
  return [...new Set(ids)];
}

/**
 * Módulos de un usuario: lo que da el rol más sus excepciones.
 *  - `modulos`: [{ id, rolIds }] (rolIds = roles con acceso, tabla modulo_rol).
 *  - `excepciones`: [{ moduloId, permitido }].
 * Devuelve [{ moduloId, delRol, excepcion (true | false | null), efectivo }].
 */
function modulosEfectivos({ rolId, modulos, excepciones = [] }) {
  const porModulo = new Map(excepciones.map((e) => [e.moduloId, e.permitido]));
  return modulos.map((m) => {
    const delRol = m.rolIds.includes(rolId);
    const excepcion = porModulo.has(m.id) ? porModulo.get(m.id) : null;
    return { moduloId: m.id, delRol, excepcion, efectivo: excepcion ?? delRol };
  });
}

/**
 * Deja sólo las excepciones que cambian algo: una que repite lo que ya da el rol no se guarda
 * (si después se cambia el rol del usuario, no debería arrastrar un permiso viejo sin sentido).
 */
function excepcionesNecesarias({ rolId, modulos, solicitadas }) {
  const porId = new Map(modulos.map((m) => [m.id, m]));
  const resultado = [];
  for (const { moduloId, permitido } of solicitadas) {
    const modulo = porId.get(Number(moduloId));
    if (!modulo) throw new RangeError(`El módulo ${moduloId} no existe`);
    if (typeof permitido !== 'boolean') throw new TypeError('permitido debe ser true o false');
    if (modulo.rolIds.includes(rolId) === permitido) continue;
    resultado.push({ moduloId: modulo.id, permitido });
  }
  return resultado;
}

module.exports = {
  ROL_ADMIN,
  ESTADOS,
  MODULO_SEGURIDAD_ID,
  MIN_CONTRASENA,
  CAMPOS_PERFIL_PROPIO,
  validarUsuario,
  erroresDatosPerfil,
  textoOpcional,
  validarCambioContrasena,
  errorContrasena,
  normalizarIds,
  modulosEfectivos,
  excepcionesNecesarias,
};
