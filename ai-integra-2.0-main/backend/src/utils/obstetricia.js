/**
 * Cálculos obstétricos. El servidor es autoritativo: el cliente los muestra
 * mientras se tipea la FUM, pero lo que se persiste se recalcula acá, para que
 * la instantánea no dependa del reloj del navegador.
 *
 * Los mismos vectores de prueba viven en el spec del cliente
 * (`integra/src/app/core/utils/obstetricia.util.spec.ts`).
 */

const MS_POR_DIA = 24 * 60 * 60 * 1000;

const aFecha = (valor) => {
  if (!valor) return null;
  // Acepta Date (lo que ya normalizó el servicio) o 'YYYY-MM-DD' del cliente.
  const iso = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor).slice(0, 10);
  const f = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(f.getTime()) ? null : f;
};

/** Regla de Naegele: FUM + 280 días. */
function calcularFpp(fum) {
  const inicio = aFecha(fum);
  if (!inicio) return null;
  return new Date(inicio.getTime() + 280 * MS_POR_DIA);
}

/**
 * Edad gestacional a una fecha dada. Devuelve `null` si la FUM es posterior a
 * esa fecha (dato mal cargado) o si supera las 45 semanas, que ya no es un
 * embarazo en curso sino una FUM vieja que nadie actualizó.
 */
function calcularEdadGestacional(fum, fechaControl) {
  const inicio = aFecha(fum);
  const fin = aFecha(fechaControl) ?? new Date();
  if (!inicio) return null;

  const dias = Math.floor((fin.getTime() - inicio.getTime()) / MS_POR_DIA);
  if (dias < 0 || dias > 45 * 7) return null;

  return { semanas: Math.floor(dias / 7), dias: dias % 7 };
}

module.exports = { calcularFpp, calcularEdadGestacional };
