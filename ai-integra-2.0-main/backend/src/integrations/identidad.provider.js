const env = require('../config/env');

/**
 * Proveedor de validación de identidad.
 *
 * Contrato único para SEGIP / OVT / SEPREC / GESTORA. Hoy solo está implementado
 * el simulador; cuando haya credenciales se agrega el adaptador real y se cambia
 * `IDENTIDAD_PROVEEDOR` sin tocar el servicio que lo consume.
 *
 * Toda implementación debe devolver:
 *   { resultado, camposObservados, mensaje, respuestaCruda }
 * donde resultado ∈ COINCIDE | NO_COINCIDE | NO_ENCONTRADO | ERROR
 */

const RESULTADOS = ['COINCIDE', 'NO_COINCIDE', 'NO_ENCONTRADO', 'ERROR'];
const FUENTES = ['SEGIP', 'OVT', 'SEPREC', 'GESTORA'];

const normalizar = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();

/**
 * Simulador determinista: la misma persona siempre da el mismo resultado, para
 * que las demos y las pruebas sean reproducibles.
 *
 * Los casos problemáticos se enumeran por documento en vez de derivarse de un
 * dígito, para que coincidan exactamente con los estados que siembra
 * `seed/seed.js`; si no, revalidar a alguien "validado" lo cambiaría de estado y
 * parecería un error del sistema.
 */
const DOCUMENTOS_OBSERVADOS = new Set(['4567123']);
const DOCUMENTOS_NO_ENCONTRADOS = new Set(['2298456']);

function simulador(persona) {
  const doc = persona.numeroDocumento;

  if (!doc) {
    return {
      resultado: 'NO_ENCONTRADO',
      camposObservados: ['numeroDocumento'],
      mensaje: 'La persona no tiene documento de identidad registrado',
      respuestaCruda: { simulado: true },
    };
  }

  if (DOCUMENTOS_NO_ENCONTRADOS.has(doc)) {
    return {
      resultado: 'NO_ENCONTRADO',
      camposObservados: ['numeroDocumento'],
      mensaje: `El documento ${doc} no figura en el registro civil`,
      respuestaCruda: { simulado: true, consultado: doc },
    };
  }

  if (DOCUMENTOS_OBSERVADOS.has(doc)) {
    return {
      resultado: 'NO_COINCIDE',
      camposObservados: ['primerApellido', 'fechaNacimiento'],
      mensaje: 'Los datos registrados no coinciden con el registro civil',
      respuestaCruda: {
        simulado: true,
        consultado: doc,
        registroCivil: {
          nombres: normalizar(persona.nombres),
          primerApellido: `${normalizar(persona.primerApellido)} (difiere)`,
        },
      },
    };
  }

  return {
    resultado: 'COINCIDE',
    camposObservados: [],
    mensaje: 'Los datos coinciden con el registro civil',
    respuestaCruda: {
      simulado: true,
      consultado: doc,
      registroCivil: {
        nombres: normalizar(persona.nombres),
        primerApellido: normalizar(persona.primerApellido),
        fechaNacimiento: persona.fechaNacimiento,
      },
    },
  };
}

const IMPLEMENTACIONES = { simulador };

/** Consulta la fuente configurada. `fuente` queda registrada en el historial. */
async function validar(persona, fuente = 'SEGIP') {
  if (!FUENTES.includes(fuente)) {
    throw new Error(`Fuente de validación no soportada: ${fuente}`);
  }
  const impl = IMPLEMENTACIONES[env.identidad.proveedor];
  if (!impl) {
    return {
      resultado: 'ERROR',
      camposObservados: [],
      mensaje: `Proveedor de identidad no implementado: ${env.identidad.proveedor}`,
      respuestaCruda: null,
    };
  }
  return impl(persona, fuente);
}

module.exports = { validar, RESULTADOS, FUENTES };
