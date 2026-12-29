import { Modulo } from '../models/modulo.model';

export const RUTA_VIGENCIA = '/vigencia-derechos';

/** Los que encabezan el menú, en este orden; el resto conserva el suyo. */
const PRIMEROS = ['/afiliacion', '/cotizaciones', RUTA_VIGENCIA, '/medicina-trabajo', '/reserva-fichas', '/subsidios'];

export function ordenarNavegacion(modulos: Modulo[]): Modulo[] {
  const posicion = (ruta: string) => {
    const i = PRIMEROS.indexOf(ruta);
    return i < 0 ? PRIMEROS.length : i;
  };
  return [...modulos].sort((a, b) => {
    const posicionA = posicion(a.mdl_ruta);
    const posicionB = posicion(b.mdl_ruta);
    return posicionA - posicionB || (posicionA === PRIMEROS.length ? a.mdl_orden - b.mdl_orden : 0);
  });
}

const cubre = (ruta: string, url: string): boolean => url === ruta || url.startsWith(ruta + '/');

/** Módulo al que pertenece la URL (sin query). Si coinciden varios, el más específico. */
export function moduloDeUrl(modulos: Modulo[], url: string): Modulo | undefined {
  return modulos.filter(m => cubre(m.mdl_ruta, url))
    .sort((a, b) => b.mdl_ruta.length - a.mdl_ruta.length)[0];
}
