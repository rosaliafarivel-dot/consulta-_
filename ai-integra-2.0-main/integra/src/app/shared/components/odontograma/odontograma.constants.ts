import { EstadoPiezaDental } from '../../../core/models/odontologia.model';

/** Orden del ciclado al tocar una pieza. */
export const CICLO_ESTADOS: EstadoPiezaDental[] = [
  'sano', 'caries', 'obturado', 'ausente', 'extraccion_indicada',
];

export const ETIQUETA_ESTADO_PIEZA: Record<EstadoPiezaDental, string> = {
  sano: 'Sano',
  caries: 'Caries',
  obturado: 'Obturado',
  ausente: 'Ausente',
  extraccion_indicada: 'Extracción indicada',
};

/** Nombre anatómico de cada pieza (numeración universal 1-32), para tooltip/accesibilidad. */
export const NOMBRE_PIEZA: Record<number, string> = {
  1: 'Tercer molar superior derecho', 2: 'Segundo molar superior derecho', 3: 'Primer molar superior derecho',
  4: 'Segundo premolar superior derecho', 5: 'Primer premolar superior derecho', 6: 'Canino superior derecho',
  7: 'Incisivo lateral superior derecho', 8: 'Incisivo central superior derecho',
  9: 'Incisivo central superior izquierdo', 10: 'Incisivo lateral superior izquierdo', 11: 'Canino superior izquierdo',
  12: 'Primer premolar superior izquierdo', 13: 'Segundo premolar superior izquierdo', 14: 'Primer molar superior izquierdo',
  15: 'Segundo molar superior izquierdo', 16: 'Tercer molar superior izquierdo',
  17: 'Tercer molar inferior izquierdo', 18: 'Segundo molar inferior izquierdo', 19: 'Primer molar inferior izquierdo',
  20: 'Segundo premolar inferior izquierdo', 21: 'Primer premolar inferior izquierdo', 22: 'Canino inferior izquierdo',
  23: 'Incisivo lateral inferior izquierdo', 24: 'Incisivo central inferior izquierdo',
  25: 'Incisivo central inferior derecho', 26: 'Incisivo lateral inferior derecho', 27: 'Canino inferior derecho',
  28: 'Primer premolar inferior derecho', 29: 'Segundo premolar inferior derecho', 30: 'Primer molar inferior derecho',
  31: 'Segundo molar inferior derecho', 32: 'Tercer molar inferior derecho',
};

export type TipoPieza = 'molar' | 'premolar' | 'canino' | 'incisivo';

/** Tipo anatómico por pieza — controla el ancho relativo (los molares son más anchos). */
export const TIPO_PIEZA: Record<number, TipoPieza> = {
  1: 'molar', 2: 'molar', 3: 'molar', 4: 'premolar', 5: 'premolar', 6: 'canino', 7: 'incisivo', 8: 'incisivo',
  9: 'incisivo', 10: 'incisivo', 11: 'canino', 12: 'premolar', 13: 'premolar', 14: 'molar', 15: 'molar', 16: 'molar',
  17: 'molar', 18: 'molar', 19: 'molar', 20: 'premolar', 21: 'premolar', 22: 'canino', 23: 'incisivo', 24: 'incisivo',
  25: 'incisivo', 26: 'incisivo', 27: 'canino', 28: 'premolar', 29: 'premolar', 30: 'molar', 31: 'molar', 32: 'molar',
};

/** La arcada se dibuja por cuadrantes, con la línea media entre derecha e izquierda. */
export const CUADRANTE_SUPERIOR_DERECHO = [1, 2, 3, 4, 5, 6, 7, 8];
export const CUADRANTE_SUPERIOR_IZQUIERDO = [9, 10, 11, 12, 13, 14, 15, 16];
export const CUADRANTE_INFERIOR_DERECHO = [32, 31, 30, 29, 28, 27, 26, 25];
export const CUADRANTE_INFERIOR_IZQUIERDO = [24, 23, 22, 21, 20, 19, 18, 17];
