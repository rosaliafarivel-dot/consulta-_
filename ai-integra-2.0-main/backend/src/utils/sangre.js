/**
 * Grupos sanguíneos ABO/Rh.
 *
 * Única fuente de la lista en el servidor. Estaba escrita dos veces —en
 * `banco-sangre.service.js` como TIPOS_SANGRE y en `personas.service.js` como
 * GRUPOS_SANGUINEOS— y aunque las ocho son las ocho, dos copias de un
 * vocabulario clínico son dos cosas que se pueden desincronizar sin que nada
 * falle hasta que alguien transfunde.
 *
 * El espejo del cliente es `core/utils/sangre.util.ts`.
 */

const GRUPOS_SANGUINEOS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

/**
 * Normaliza a la forma canónica: mayúsculas y sin espacios, de modo que "o +"
 * quede en "O+". Devuelve null si viene vacío o si no es uno de los ocho; el
 * llamador decide si eso es un error o un "sin dato".
 */
function normalizarGrupo(valor) {
  const limpio = String(valor ?? '').replace(/\s+/g, '').toUpperCase();
  return GRUPOS_SANGUINEOS.includes(limpio) ? limpio : null;
}

const esGrupoValido = (valor) => normalizarGrupo(valor) !== null;

module.exports = { GRUPOS_SANGUINEOS, normalizarGrupo, esGrupoValido };
