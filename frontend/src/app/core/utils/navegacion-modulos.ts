import { Modulo } from '../models/modulo.model';

export const RUTA_VIGENCIA = '/afiliacion/verificar-derechos';

/**
 * Vigencia de Derechos se muestra como módulo propio, pero sigue siendo una
 * sección de Afiliación: no tiene fila en el catálogo ni permisos aparte. El id
 * negativo evita que se confunda con un módulo real.
 */
export const MODULO_VIGENCIA: Modulo = {
  mdl_id: -204,
  mdl_nombre: 'Vigencia de Derechos',
  mdl_descripcion: 'Consulta de vigencia, bajas médicas y reportes de asegurados',
  mdl_icono: 'shield-checkmark-outline',
  mdl_ruta: RUTA_VIGENCIA,
  mdl_orden: 1,
  mdl_color: '#2EC4C9',
  mdl_grupo: 'EMR',
  mdl_roles: [],
  mdl_activo: true,
};

/** Los que encabezan el menú, en este orden; el resto conserva el suyo. */
const PRIMEROS = ['/afiliacion', '/cotizaciones', RUTA_VIGENCIA, '/reserva-fichas', '/subsidios'];

export function ordenarNavegacion(modulos: Modulo[], conVigencia: boolean): Modulo[] {
  const todos = conVigencia ? [...modulos, MODULO_VIGENCIA] : modulos;
  const posicion = (m: Modulo) => {
    const i = PRIMEROS.indexOf(m.mdl_ruta);
    return i < 0 ? PRIMEROS.length : i;
  };
  return [...todos].sort((a, b) => posicion(a) - posicion(b));
}

const cubre = (ruta: string, url: string): boolean => url === ruta || url.startsWith(ruta + '/');

/** Módulo al que pertenece la URL (sin query). Si coinciden varios, el más específico. */
export function moduloDeUrl(modulos: Modulo[], url: string): Modulo | undefined {
  return modulos.filter(m => cubre(m.mdl_ruta, url))
    .sort((a, b) => b.mdl_ruta.length - a.mdl_ruta.length)[0];
}
