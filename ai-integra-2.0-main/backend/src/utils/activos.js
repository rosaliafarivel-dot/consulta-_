/**
 * Reglas del módulo de activos fijos.
 *
 * Acá viven los estados y qué se puede hacer desde cada uno, separado de la
 * persistencia para poder leerlo y probarlo sin base de datos. El service decide
 * *cuándo* aplicarlas; este archivo dice *cuáles son*.
 */

const ESTADOS = {
  NUEVA_ADQUISICION: 'NUEVA_ADQUISICION',
  ASIGNACION: 'ASIGNACION',
  TRANSFERENCIA: 'TRANSFERENCIA',
  MANTENIMIENTO: 'MANTENIMIENTO',
  EN_SALIDA: 'EN_SALIDA',
  BAJA: 'BAJA',
};

const CALIDADES = ['BUENO', 'REGULAR', 'MALO'];

/** Lo que se puede marcar en el acta al asignar un activo (no incluye EN_SALIDA ni BAJA). */
const TIPOS_ASIGNACION = ['ASIGNACION', 'NUEVA_ADQUISICION', 'TRANSFERENCIA', 'MANTENIMIENTO'];

const MOTIVOS_SALIDA = ['MANTENIMIENTO', 'REPARACION_EXTERNA', 'PRESTAMO_EVENTO', 'CALIBRACION', 'OTRO'];

/** Estados en los que el activo debería tener un custodio vigente. */
const ESTADOS_CON_CUSTODIO = ['ASIGNACION', 'TRANSFERENCIA', 'MANTENIMIENTO', 'EN_SALIDA'];

/** Nombre del área a la que se asigna un activo recién dado de alta (como en SIACFI). */
const AREA_ALTA_AUTOMATICA = 'ACTIVOS FIJOS';

/** Roles con acceso al módulo. `custodio_activos` sólo ve lo que tiene a su cargo. */
const ROLES_GESTION = ['admin', 'encargado_activos'];
const ROLES_SOLO_ADMIN = ['admin'];
const ROL_CUSTODIO = 'custodio_activos';

/** Un activo dado de baja o fuera de la institución no se puede asignar ni sacar. */
function puedeAsignar(estado) {
  return estado !== ESTADOS.BAJA && estado !== ESTADOS.EN_SALIDA;
}

function puedeSalir(estado) {
  return estado !== ESTADOS.BAJA && estado !== ESTADOS.EN_SALIDA;
}

/** Con una salida abierta o ya dado de baja no se da de baja: primero el retorno. */
function puedeDarseDeBaja(estado) {
  return estado !== ESTADOS.BAJA && estado !== ESTADOS.EN_SALIDA;
}

function puedeEditarse(estado) {
  return estado !== ESTADOS.BAJA;
}

/**
 * Estado al que vuelve el activo cuando retorna de una salida. Si la salida no
 * guardó el estado anterior (datos viejos) queda en ASIGNACION, no sin estado.
 */
function estadoTrasRetorno(estadoAnterior) {
  if (!estadoAnterior || estadoAnterior === ESTADOS.EN_SALIDA || estadoAnterior === ESTADOS.BAJA) {
    return ESTADOS.ASIGNACION;
  }
  return estadoAnterior;
}

/** Una salida está vencida si tiene fecha estimada de retorno anterior a hoy y sigue abierta. */
function salidaVencida(salida, hoy = new Date()) {
  if (salida.fechaRetornoReal || !salida.fechaRetornoEstimada) return false;
  const limite = new Date(salida.fechaRetornoEstimada);
  limite.setUTCHours(23, 59, 59, 999);
  return limite < hoy;
}

/**
 * Código y datos mínimos de un activo nuevo. Devuelve los mensajes de error (vacío
 * si está bien) para que el controller responda 400 con todos a la vez.
 */
function validarActivo(datos, { parcial = false } = {}) {
  const errores = [];
  const falta = (campo) => datos[campo] === undefined || datos[campo] === null || String(datos[campo]).trim() === '';
  if (!parcial) {
    if (falta('codigo')) errores.push('codigo es requerido');
    if (falta('nombre')) errores.push('nombre es requerido');
    if (falta('categoriaId')) errores.push('categoriaId es requerido');
    if (falta('zonaId')) errores.push('zonaId es requerido');
  }
  if (datos.calidad !== undefined && !CALIDADES.includes(datos.calidad)) {
    errores.push(`calidad debe ser una de: ${CALIDADES.join(', ')}`);
  }
  return errores;
}

module.exports = {
  ESTADOS,
  CALIDADES,
  TIPOS_ASIGNACION,
  MOTIVOS_SALIDA,
  ESTADOS_CON_CUSTODIO,
  AREA_ALTA_AUTOMATICA,
  ROLES_GESTION,
  ROLES_SOLO_ADMIN,
  ROL_CUSTODIO,
  puedeAsignar,
  puedeSalir,
  puedeDarseDeBaja,
  puedeEditarse,
  estadoTrasRetorno,
  salidaVencida,
  validarActivo,
};
