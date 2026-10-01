/**
 * Cálculos obstétricos para mostrar mientras se tipea la FUM.
 *
 * Lo que se persiste NO sale de acá: el servidor recalcula y pisa
 * (`backend/src/utils/obstetricia.js`), para que la instantánea del control no
 * dependa del reloj del navegador. Los vectores de prueba son los mismos en
 * ambos lados.
 */

const MS_POR_DIA = 24 * 60 * 60 * 1000;

function aFecha(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null;
  const iso = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor).slice(0, 10);
  const f = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(f.getTime()) ? null : f;
}

/** Regla de Naegele: FUM + 280 días. */
export function calcularFpp(fum: string | Date | null | undefined): Date | null {
  const inicio = aFecha(fum);
  return inicio ? new Date(inicio.getTime() + 280 * MS_POR_DIA) : null;
}

export interface EdadGestacional {
  semanas: number;
  dias: number;
}

/**
 * Devuelve `null` si la FUM es posterior al control (dato mal cargado) o si
 * supera las 45 semanas, que ya no es un embarazo en curso sino una FUM vieja.
 */
export function calcularEdadGestacional(
  fum: string | Date | null | undefined,
  fechaControl?: string | Date | null,
): EdadGestacional | null {
  const inicio = aFecha(fum);
  const fin = aFecha(fechaControl) ?? new Date();
  if (!inicio) return null;

  const dias = Math.floor((fin.getTime() - inicio.getTime()) / MS_POR_DIA);
  if (dias < 0 || dias > 45 * 7) return null;

  return { semanas: Math.floor(dias / 7), dias: dias % 7 };
}

/** "28+2 semanas", que es como se escribe en la historia clínica. */
export function formatearEdadGestacional(eg: EdadGestacional | null): string {
  return eg ? `${eg.semanas}+${eg.dias} semanas` : '—';
}
