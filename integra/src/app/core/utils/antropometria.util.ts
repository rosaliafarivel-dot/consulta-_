/**
 * Antropometría pediátrica y percentilado contra las tablas OMS.
 *
 * Las tablas vienen en formato LMS (`[x, L, M, S]`), que es como las publica la
 * OMS: con L, M y S se deriva cualquier percentil y también el z-score del
 * paciente, que es el dato clínicamente útil. Guardar percentiles ya calculados
 * habría obligado a un archivo por cada percentil que se quisiera dibujar.
 */

export interface FilaLms {
  /** Edad en meses, o talla en cm para las curvas peso/talla. */
  x: number;
  l: number;
  m: number;
  s: number;
}

export interface PuntoSerie {
  x: number;
  y: number;
}

/** Edad en meses con un decimal; `Paciente.edad` viene en años y no sirve para lactantes. */
export function edadEnMeses(fechaNacimiento: string | Date, hasta?: string | Date): number {
  const nac = new Date(fechaNacimiento);
  const fin = hasta ? new Date(hasta) : new Date();
  const dias = (fin.getTime() - nac.getTime()) / (24 * 60 * 60 * 1000);
  return Math.round((dias / 30.4375) * 10) / 10;
}

/** Peso en kg, talla en cm. Devuelve null si falta alguno. */
export function calcularImc(pesoKg: number | null | undefined, tallaCm: number | null | undefined): number | null {
  if (!pesoKg || !tallaCm) return null;
  const metros = tallaCm / 100;
  return Math.round((pesoKg / (metros * metros)) * 10) / 10;
}

/**
 * z = ((X/M)^L − 1) / (L·S). Cuando L es 0 la fórmula degenera y se usa el
 * límite logarítmico.
 */
export function zScoreLms(valor: number, { l, m, s }: Pick<FilaLms, 'l' | 'm' | 's'>): number {
  if (!m || !s) return 0;
  const z = l === 0 ? Math.log(valor / m) / s : (Math.pow(valor / m, l) - 1) / (l * s);
  return Math.round(z * 100) / 100;
}

/** Inversa: el valor que corresponde a un z dado. Con esto se dibujan las bandas. */
export function valorDesdeZ(z: number, { l, m, s }: Pick<FilaLms, 'l' | 'm' | 's'>): number {
  return l === 0 ? m * Math.exp(s * z) : m * Math.pow(1 + l * s * z, 1 / l);
}

/** Aproximación de la normal acumulada (Abramowitz & Stegun 26.2.17). */
export function percentilDesdeZ(z: number): number {
  const signo = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t
    + 0.254829592) * t * Math.exp(-x * x);
  return Math.round(((1 + signo * y) / 2) * 1000) / 10;
}

/** Interpola la fila LMS para una x que cae entre dos filas de la tabla. */
export function filaParaX(tabla: FilaLms[], x: number): FilaLms | null {
  if (!tabla?.length) return null;
  if (x <= tabla[0].x) return tabla[0];
  if (x >= tabla[tabla.length - 1].x) return tabla[tabla.length - 1];

  const i = tabla.findIndex(f => f.x > x);
  const a = tabla[i - 1];
  const b = tabla[i];
  const p = (x - a.x) / (b.x - a.x);
  const mezcla = (ka: number, kb: number) => ka + (kb - ka) * p;
  return { x, l: mezcla(a.l, b.l), m: mezcla(a.m, b.m), s: mezcla(a.s, b.s) };
}

/** Curva de un percentil sobre toda la tabla, para dibujarla como banda. */
export function curvaPercentil(tabla: FilaLms[], z: number): PuntoSerie[] {
  return tabla.map(f => ({ x: f.x, y: Math.round(valorDesdeZ(z, f) * 100) / 100 }));
}
