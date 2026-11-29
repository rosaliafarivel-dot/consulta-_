/**
 * Matrícula del asegurado (CNS): `AA-MMDD-XYZ`.
 *
 * Esto es sólo la vista previa mientras se llena el alta. **La matrícula
 * definitiva la asigna el servidor** (`backend/src/utils/matricula.js`), que es
 * el único que puede comprobar si la clave ya está tomada y agregar el dígito
 * de diferenciación. Los vectores de prueba son los mismos en ambos lados.
 */

const MESES_MUJER = 50;

function inicial(texto: string | null | undefined, posicion = 0): string {
  const limpio = (texto ?? '').trim();
  return limpio.length > posicion ? limpio[posicion].toUpperCase() : '';
}

/** Con dos apellidos, una letra de cada uno; con uno solo, sus dos primeras. */
function letras(primerApellido?: string | null, segundoApellido?: string | null, nombres?: string | null): string | null {
  const paterno = (primerApellido ?? '').trim();
  const materno = (segundoApellido ?? '').trim();
  const nombre = inicial(nombres);

  if (!paterno && !materno) return null;
  if (!materno) return `${inicial(paterno)}${inicial(paterno, 1)}${nombre}`;
  if (!paterno) return `${inicial(materno)}${inicial(materno, 1)}${nombre}`;
  return `${inicial(paterno)}${inicial(materno)}${nombre}`;
}

export interface DatosMatricula {
  fechaNacimiento?: string | null;
  sexo?: string | null;
  nombres?: string | null;
  primerApellido?: string | null;
  segundoApellido?: string | null;
}

/** `null` mientras falte algún dato: es preferible no mostrar nada a mostrar una clave a medias. */
export function generarMatricula(datos: DatosMatricula): string | null {
  const iso = (datos.fechaNacimiento ?? '').slice(0, 10);
  const fecha = iso ? new Date(`${iso}T00:00:00.000Z`) : null;
  const tresLetras = letras(datos.primerApellido, datos.segundoApellido, datos.nombres);
  if (!fecha || Number.isNaN(fecha.getTime()) || !tresLetras || tresLetras.length !== 3) return null;

  const anio = String(fecha.getUTCFullYear() % 100).padStart(2, '0');
  // El mes es lo único que codifica el género: a las mujeres se les suma 50.
  const mes = (datos.sexo ?? '').toUpperCase() === 'F'
    ? fecha.getUTCMonth() + 1 + MESES_MUJER
    : fecha.getUTCMonth() + 1;
  const dia = fecha.getUTCDate();

  return `${anio}-${String(mes).padStart(2, '0')}${String(dia).padStart(2, '0')}-${tresLetras}`;
}
