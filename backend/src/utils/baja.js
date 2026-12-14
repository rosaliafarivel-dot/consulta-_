/**
 * Reglas del trámite de baja.
 *
 * Acá vive lo normativo —plazos, requisitos documentales, cesantía y límites de
 * edad— separado de la persistencia, para que se pueda leer y probar sin base
 * de datos. El service decide *cuándo* aplicarlas; este archivo dice *cuáles
 * son*.
 */

const TIPOS = ['TITULAR', 'BENEFICIARIO'];

/** Días calendario que tiene la empresa para reportar la desvinculación. */
const PLAZO_REPORTE_DIAS = 30;

/** Meses de cesantía: derecho a prestaciones en especie después de la baja. */
const MESES_CESANTIA = 2;

/**
 * Meses cotizados que se exigen para conceder la cesantía.
 *
 * El reglamento habla de "un mínimo de cotizaciones previas exigidas por ley"
 * sin fijar el número en el texto que originó este módulo. **Queda en 2 como
 * valor provisional y es el único lugar donde se cambia**; los meses efectivos
 * los declara quien registra la baja, no se deducen de las planillas, que son
 * por empresa y no dicen qué persona cotizó.
 */
const MESES_COTIZADOS_MINIMOS = 2;

/** Edad a la que un hijo deja de ser beneficiario si no acredita estudios. */
const EDAD_LIMITE_HIJO = 19;

/** Tope al que llega la prórroga por estudios. */
const EDAD_LIMITE_HIJO_CON_ESTUDIOS = 25;

/** Con cuánta anticipación se avisa que un beneficiario va a vencer. */
const DIAS_AVISO_VENCIMIENTO = 60;

/**
 * Causales de baja, con el tipo al que aplican y los documentos que exigen.
 *
 * `documentos` son tipos de DocumentoRespaldo; los marcados en `obligatorios`
 * impiden registrar la baja si faltan. El resto se pide pero no bloquea: en
 * ventanilla es común que el carnet original llegue después.
 */
const CAUSALES = {
  RENUNCIA: {
    tipo: 'TITULAR',
    etiqueta: 'Renuncia',
    documentos: ['AVC_04', 'CI_TITULAR', 'CARNET_ASEGURADO', 'ULTIMA_BOLETA_PAGO', 'CARTA_RENUNCIA'],
    obligatorios: ['AVC_04', 'CARTA_RENUNCIA'],
  },
  DESPIDO: {
    tipo: 'TITULAR',
    etiqueta: 'Despido',
    documentos: ['AVC_04', 'CI_TITULAR', 'CARNET_ASEGURADO', 'ULTIMA_BOLETA_PAGO', 'MEMORANDUM_DESPIDO'],
    obligatorios: ['AVC_04', 'MEMORANDUM_DESPIDO'],
  },
  CESE_FUNCIONES: {
    tipo: 'TITULAR',
    etiqueta: 'Cese de funciones',
    documentos: ['AVC_04', 'CI_TITULAR', 'CARNET_ASEGURADO', 'ULTIMA_BOLETA_PAGO', 'FINIQUITO'],
    obligatorios: ['AVC_04', 'FINIQUITO'],
  },
  FALLECIMIENTO: {
    tipo: 'TITULAR',
    etiqueta: 'Fallecimiento',
    documentos: ['AVC_04', 'CERTIFICADO_DEFUNCION'],
    obligatorios: ['CERTIFICADO_DEFUNCION'],
  },
  EXCEPCIONAL: {
    tipo: 'TITULAR',
    etiqueta: 'Baja excepcional por accidente',
    documentos: [],
    obligatorios: [],
    exigeDetalle: true,
  },
  DIVORCIO: {
    tipo: 'BENEFICIARIO',
    etiqueta: 'Divorcio o desvinculación',
    documentos: ['SENTENCIA_DIVORCIO', 'CI_TITULAR'],
    obligatorios: ['SENTENCIA_DIVORCIO'],
  },
  LIMITE_EDAD: {
    tipo: 'BENEFICIARIO',
    etiqueta: 'Límite de edad',
    documentos: [],
    obligatorios: [],
  },
  ARRASTRE_TITULAR: {
    tipo: 'BENEFICIARIO',
    etiqueta: 'Baja del titular',
    documentos: [],
    obligatorios: [],
    /// No se elige: la genera el sistema al dar de baja al titular.
    automatica: true,
  },
  OTRO: {
    tipo: 'BENEFICIARIO',
    etiqueta: 'Otro',
    documentos: [],
    obligatorios: [],
    /// Como la condición OTROS de la afiliación: hay que explicarla.
    exigeDetalle: true,
  },
};

/** Las que un operador puede elegir; ARRASTRE_TITULAR queda fuera. */
const CAUSALES_ELEGIBLES = Object.keys(CAUSALES).filter((c) => !CAUSALES[c].automatica);

/**
 * Normaliza a medianoche UTC. Acepta tanto 'AAAA-MM-DD' como un Date: con un
 * Date hay que pasar por toISOString(), porque String(fecha) da "Mon Sep 28
 * 2026 …" y recortar diez caracteres de ahí no es una fecha.
 */
const soloFecha = (v) => {
  const texto = v instanceof Date ? v.toISOString() : String(v);
  return new Date(`${texto.slice(0, 10)}T00:00:00.000Z`);
};
const aISO = (d) => d.toISOString().slice(0, 10);

/** Días calendario entre dos fechas; negativo si la segunda es anterior. */
function diasEntre(desde, hasta) {
  const ms = soloFecha(hasta).getTime() - soloFecha(desde).getTime();
  return Math.round(ms / 86400000);
}

/**
 * Suma meses conservando el día. Si el día no existe en el mes destino (31 de
 * enero + 1 mes), cae en el último día de ese mes en vez de saltar al siguiente.
 */
function sumarMeses(fecha, meses) {
  const d = soloFecha(fecha);
  const dia = d.getUTCDate();
  const destino = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1));
  const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
  destino.setUTCDate(Math.min(dia, ultimoDia));
  return destino;
}

/**
 * ¿La empresa reportó dentro del plazo? Devuelve los días transcurridos y si se
 * pasó. No bloquea la baja: una baja tardía igual hay que registrarla, y lo que
 * corresponde es dejar constancia del atraso.
 */
function evaluarPlazo(fechaHechoGenerador, fechaPresentacion) {
  const dias = diasEntre(fechaHechoGenerador, fechaPresentacion);
  return {
    diasTranscurridos: dias,
    plazoDias: PLAZO_REPORTE_DIAS,
    fueraDePlazo: dias > PLAZO_REPORTE_DIAS,
    diasDeAtraso: Math.max(0, dias - PLAZO_REPORTE_DIAS),
  };
}

/**
 * Hasta cuándo corre la cesantía, o null si no corresponde.
 *
 * Se cuenta desde el último día cubierto —la fecha de fin de la afiliación—,
 * no desde la presentación del trámite: si la empresa reporta tarde, el
 * asegurado no gana cobertura extra por el atraso ajeno.
 */
function calcularCesantia(fechaFinAfiliacion, mesesCotizados) {
  const meses = Number(mesesCotizados);
  if (!Number.isFinite(meses) || meses < MESES_COTIZADOS_MINIMOS) return null;
  return sumarMeses(fechaFinAfiliacion, MESES_CESANTIA);
}

/** ¿Esta afiliación cerrada todavía cubre por cesantía, a la fecha dada? */
function enCesantia(cesantiaHasta, hoy = new Date()) {
  if (!cesantiaHasta) return false;
  return diasEntre(hoy, cesantiaHasta) >= 0;
}

/** Qué documentos obligatorios faltan, según los tipos ya presentados. */
function requisitosFaltantes(causal, tiposPresentados = []) {
  const definicion = CAUSALES[causal];
  if (!definicion) return [];
  const presentes = new Set(tiposPresentados);
  return definicion.obligatorios.filter((t) => !presentes.has(t));
}

/**
 * ¿Este beneficiario superó el límite de edad?
 *
 * Un hijo deja de serlo a los 19, salvo que tenga prórroga por estudios
 * vigente, y en ningún caso pasa de los 25. Los demás parentescos no vencen
 * por edad.
 */
const parentescosHijo = ['HIJO', 'HIJA', 'HIJO/A', 'HIJO(A)', 'HIJO/HIJA', 'HIJA/HIJO'];
const esHijo = parentesco => parentescosHijo.includes(String(parentesco).replace(/\s+/g, '').toUpperCase());
const fechaBolivia = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });
function evaluarLimiteEdad({ parentesco, fechaNacimiento, prorrogaEstudiosHasta }, hoy = fechaBolivia.format(new Date())) {
  if (!fechaNacimiento || !esHijo(parentesco)) return { aplica: false, vencido: false, porVencer: false };

  const nacimiento = soloFecha(fechaNacimiento);
  const cumple = (edad) => {
    const f = new Date(nacimiento);
    f.setUTCFullYear(f.getUTCFullYear() + edad);
    return f;
  };

  const tope = cumple(EDAD_LIMITE_HIJO_CON_ESTUDIOS);
  const prorrogaVigente = prorrogaEstudiosHasta
    && diasEntre(hoy, prorrogaEstudiosHasta) >= 0
    && diasEntre(hoy, tope) > 0;

  const limiteOrdinario = cumple(EDAD_LIMITE_HIJO);
  const limite = prorrogaEstudiosHasta
    ? new Date(Math.max(limiteOrdinario.getTime(), Math.min(soloFecha(prorrogaEstudiosHasta).getTime(), tope.getTime())))
    : limiteOrdinario;
  const diasParaVencer = diasEntre(hoy, limite);

  const vencido = diasParaVencer < 0 || (diasParaVencer === 0 && (!prorrogaVigente || +limite === +tope));
  return {
    aplica: true,
    vencido,
    porVencer: !vencido && diasParaVencer <= DIAS_AVISO_VENCIMIENTO,
    fechaLimite: aISO(limite),
    diasParaVencer,
    prorrogaVigente: !!prorrogaVigente,
  };
}

module.exports = {
  TIPOS, CAUSALES, CAUSALES_ELEGIBLES,
  PLAZO_REPORTE_DIAS, MESES_CESANTIA, MESES_COTIZADOS_MINIMOS,
  EDAD_LIMITE_HIJO, EDAD_LIMITE_HIJO_CON_ESTUDIOS, DIAS_AVISO_VENCIMIENTO,
  diasEntre, sumarMeses, evaluarPlazo, calcularCesantia, enCesantia,
  requisitosFaltantes, evaluarLimiteEdad, parentescosHijo, esHijo, fechaBolivia,
};
