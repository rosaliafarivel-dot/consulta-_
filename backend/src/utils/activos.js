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
  /** El activo volvió a Activos Fijos (lo tiene un encargado) y espera nueva asignación. */
  DEVUELTO: 'DEVUELTO',
  EN_SALIDA: 'EN_SALIDA',
  BAJA: 'BAJA',
};

const CALIDADES = ['BUENO', 'REGULAR', 'MALO'];

/** Lo que se puede marcar en el acta al asignar un activo (no incluye EN_SALIDA ni BAJA). */
const TIPOS_ASIGNACION = ['ASIGNACION', 'NUEVA_ADQUISICION', 'TRANSFERENCIA', 'MANTENIMIENTO'];

const MOTIVOS_SALIDA = ['MANTENIMIENTO', 'REPARACION_EXTERNA', 'PRESTAMO_EVENTO', 'CALIBRACION', 'OTRO'];

/** Estados en los que el activo debería tener un custodio vigente. */
const ESTADOS_CON_CUSTODIO = ['NUEVA_ADQUISICION', 'ASIGNACION', 'TRANSFERENCIA', 'MANTENIMIENTO', 'DEVUELTO', 'EN_SALIDA'];

/** `tipo` de la fila de historial que registra la devolución al encargado de Activos Fijos. */
const TIPO_DEVOLUCION = 'DEVOLUCION';

/** Nombre del área a la que se asigna un activo recién dado de alta (como en SIACFI). */
const AREA_ALTA_AUTOMATICA = 'ACTIVOS FIJOS';

/** ¿El área es la de Activos Fijos (los encargados que reciben las devoluciones)? */
function esAreaActivosFijos(nombre) {
  return String(nombre ?? '').trim().toUpperCase() === AREA_ALTA_AUTOMATICA;
}

/**
 * Entre los custodios activos del área ACTIVOS FIJOS, quien recibe las devoluciones: primero el que tiene
 * cargo de «Encargado»; a igualdad, el de menor id. Es determinista (SIACFI lo sorteaba al azar, y el
 * acta salía con un encargado distinto cada vez).
 */
function elegirEncargado(candidatos = []) {
  const ordenados = [...candidatos].sort((a, b) => {
    const ea = /ENCARGAD/i.test(a.cargo ?? '') ? 0 : 1;
    const eb = /ENCARGAD/i.test(b.cargo ?? '') ? 0 : 1;
    return ea - eb || a.id - b.id;
  });
  return ordenados[0] ?? null;
}

/**
 * Al reasignar un activo cuyo custodio vigente no es de Activos Fijos, primero vuelve a Activos Fijos
 * (devolución) y de ahí pasa al nuevo custodio. No hace falta si ya lo tiene Activos Fijos o si el destino
 * es Activos Fijos (en ese caso la propia asignación ya es la devolución).
 */
function requiereDevolucion(custodioVigente, custodioDestino) {
  if (!custodioVigente) return false;
  return !esAreaActivosFijos(custodioVigente.area?.nombre) && !esAreaActivosFijos(custodioDestino?.area?.nombre);
}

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
  return new Date(salida.fechaRetornoEstimada) < diaBolivia(hoy);
}

// Las columnas DATE se representan a medianoche UTC. El día operativo cambia a las 04:00 UTC.
function diaBolivia(instante) {
  const fecha = new Date(Number(instante) - 4 * 3600000);
  fecha.setUTCHours(0, 0, 0, 0);
  return fecha;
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
  TIPO_DEVOLUCION,
  esAreaActivosFijos,
  elegirEncargado,
  requiereDevolucion,
  ROLES_GESTION,
  ROLES_SOLO_ADMIN,
  ROL_CUSTODIO,
  puedeAsignar,
  puedeSalir,
  puedeDarseDeBaja,
  puedeEditarse,
  estadoTrasRetorno,
  salidaVencida,
  diaBolivia,
  validarActivo,
};
