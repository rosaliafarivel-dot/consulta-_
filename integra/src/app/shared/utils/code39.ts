/**
 * Código de barras Code 39 (el que generaba SIACFI con code39.php).
 * Cada carácter son 9 elementos alternando barra/espacio, 3 de ellos anchos.
 * Se acepta 0-9, A-Z, espacio y - . $ / + %  (los códigos de activo como «11-02012» entran).
 */
const PATRONES: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
  $: 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn'
};

export interface ElementoBarra {
  /** true = barra negra, false = espacio. */
  barra: boolean;
  /** Ancho en módulos: 1 = estrecho, `razon` = ancho. */
  ancho: number;
}

/** Caracteres que Code 39 no puede representar en `texto` (vacío = se puede imprimir). */
export function caracteresInvalidos(texto: string): string[] {
  return [...new Set([...texto.toUpperCase()].filter(c => c === '*' || !PATRONES[c]))];
}

/** Secuencia de barras y espacios de `*texto*`, con un espacio estrecho entre caracteres. */
export function codificarCode39(texto: string, razon = 3): ElementoBarra[] {
  const limpio = texto.toUpperCase();
  const malos = caracteresInvalidos(limpio);
  if (malos.length) throw new Error(`Code 39 no admite: ${malos.join(' ')}`);
  const elementos: ElementoBarra[] = [];
  [...`*${limpio}*`].forEach((c, i) => {
    if (i > 0) elementos.push({ barra: false, ancho: 1 });
    [...PATRONES[c]].forEach((p, k) => elementos.push({ barra: k % 2 === 0, ancho: p === 'w' ? razon : 1 }));
  });
  return elementos;
}

/** Ancho total en módulos (para escalar el código al espacio disponible). */
export function anchoEnModulos(elementos: ElementoBarra[]): number {
  return elementos.reduce((s, e) => s + e.ancho, 0);
}
