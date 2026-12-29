import { Campo } from './medicina-trabajo.service';

/** «Bajo» o «Alto» si el resultado sale del rango de referencia. */
export function fueraDeRango(f: Campo, valor: unknown): string {
  const texto = String(valor ?? '').trim().replace(',', '.');
  if (f.minimo === undefined || f.maximo === undefined || !texto || !Number.isFinite(Number(texto))) return '';
  return Number(texto) < f.minimo ? 'Bajo' : Number(texto) > f.maximo ? 'Alto' : '';
}

/** El texto de una opción, no su código. */
export const valorDe = (f: Campo, valor: unknown): string => (f.tipo === 'lista' ? f.opciones?.find(([k]) => k === valor)?.[1] : null) ?? String(valor ?? '');
export const fechaCorta = (fecha: string | null | undefined): string => (fecha ? fecha.slice(0, 10).split('-').reverse().join('/') : '');

/** Antes de imprimir, muestra cada `selector` como una hoja con su tamaño y sus márgenes. No cambia lo impreso, que usa @page. */
export const hojaEnPantalla = (selector: string, ancho: string, alto: string, margen: string): string => `@media screen{
  html{background:#d9dce1}body{padding:20px;background:none}
  ${selector}{width:${ancho};min-height:${alto};margin:0 auto 20px;padding:${margen};background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.28)}}
  @media screen and (min-width:1100px){${selector}{zoom:${parseFloat(ancho) > 9 ? 1 : 1.25}}}`;
