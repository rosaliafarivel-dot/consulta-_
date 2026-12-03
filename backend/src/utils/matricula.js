/**
 * Matrícula del asegurado (CNS).
 *
 * Clave de once caracteres, ocho números y tres letras, que se escribe en tres
 * bloques: `AA-MMDD-XYZ`.
 *
 *   AA    dos últimos dígitos del año de nacimiento
 *   MM    mes de nacimiento; **a las mujeres se les suma 50** (enero 01/51 …
 *         diciembre 12/62). Es lo único que distingue el género en la clave.
 *   DD    día de nacimiento
 *   X     1ra letra del apellido paterno
 *   Y     1ra letra del apellido materno
 *   Z     1ra letra del primer nombre
 *
 * Dos excepciones de la norma:
 * - **Un solo apellido**: se usan sus dos primeras letras en lugar de una de
 *   cada apellido (FERNANDO PACHECO, 14/10/1990 → `1990-1014-PAF`). Por eso el
 *   sistema pide dejar en blanco la casilla del apellido inexistente, no
 *   repetir el que hay.
 * - **Claves idénticas**: dos personas pueden generar la misma matrícula
 *   (mismo día de nacimiento e iniciales). A la segunda se le añade un dígito
 *   de diferenciación: `2015-0520-LCJ1`.
 *
 * La matrícula se asigna **una sola vez, al registrar a la persona**; editar
 * sus datos después no la cambia.
 */

const ApiError = require('./api-error');
const MESES_MUJER = 50;

/** Primera letra útil, en mayúscula. Devuelve '' si no hay ninguna. */
function inicial(texto, posicion = 0) {
  const limpio = String(texto ?? '').trim();
  return limpio.length > posicion ? limpio[posicion].toUpperCase() : '';
}

/**
 * Las tres letras de la clave. Con dos apellidos: una de cada uno más la del
 * primer nombre. Con uno solo: sus dos primeras letras más la del nombre.
 */
function letras({ primerApellido, segundoApellido, nombres }) {
  const paterno = String(primerApellido ?? '').trim();
  const materno = String(segundoApellido ?? '').trim();
  const nombre = inicial(nombres);

  if (!paterno && !materno) return null;
  if (!materno) return `${inicial(paterno)}${inicial(paterno, 1)}${nombre}`;
  if (!paterno) return `${inicial(materno)}${inicial(materno, 1)}${nombre}`;
  return `${inicial(paterno)}${inicial(materno)}${nombre}`;
}

/** Mes con el desplazamiento de género aplicado. */
function mesDeLaClave(mes, sexo) {
  return String(sexo).toUpperCase() === 'F' ? mes + MESES_MUJER : mes;
}

function aFecha(valor) {
  if (!valor) return null;
  const iso = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor).slice(0, 10);
  const f = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(f.getTime()) ? null : f;
}

/**
 * Matrícula base, sin dígito de diferenciación. Devuelve `null` si falta algún
 * dato: es preferible no tener matrícula a tener una mal formada.
 */
function generarMatricula({ fechaNacimiento, sexo, nombres, primerApellido, segundoApellido }) {
  const fecha = aFecha(fechaNacimiento);
  const tresLetras = letras({ primerApellido, segundoApellido, nombres });
  if (!fecha || !tresLetras || tresLetras.length !== 3) return null;

  const anio = String(fecha.getUTCFullYear() % 100).padStart(2, '0');
  const mes = mesDeLaClave(fecha.getUTCMonth() + 1, sexo);
  const dia = fecha.getUTCDate();

  return `${anio}-${String(mes).padStart(2, '0')}${String(dia).padStart(2, '0')}-${tresLetras}`;
}

/**
 * Añade el dígito de diferenciación si la base ya está tomada. `estaTomada` es
 * una función que responde si una matrícula existe (la consulta a la base la
 * pone quien llama, para que esto siga siendo puro y testeable).
 */
async function generarMatriculaUnica(persona, estaTomada) {
  const base = generarMatricula(persona);
  return base ? siguienteMatricula(base, estaTomada) : null;
}

async function siguienteMatricula(base, estaTomada) {
  if (!(await estaTomada(base))) return base;

  // La norma habla de "un dígito adicional en número 1"; si ese también está
  // tomado se sigue contando, que es la única forma de mantenerla única.
  for (let n = 1; n <= 9; n += 1) {
    const candidata = `${base}${n}`;
    if (!(await estaTomada(candidata))) return candidata;
  }
  throw new ApiError(409, 'matricula_sin_disponibilidad', 'No hay dígito de diferenciación libre para la matrícula generada. Solicite revisión antes de registrar otra persona con esos datos.');
}

module.exports = { generarMatricula, generarMatriculaUnica, siguienteMatricula, MESES_MUJER };
