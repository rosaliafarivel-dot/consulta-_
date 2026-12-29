/** Fichas del día: 56 citas de 08:00 a 12:15, como en el sistema original. */
const REPARTO = [
  ...['08', '09'].flatMap((h) => ['00', '15', '30', '45'].map((m) => [`${h}:${m}`, 4])),
  ['10:00', 4], ['10:15', 4], ['10:30', 4], ['10:45', 3],
  ['11:00', 2], ['11:15', 2], ['11:30', 2], ['11:45', 1],
  ['12:00', 1], ['12:15', 1],
];
const HORARIOS = REPARTO.flatMap(([hora, cupos]) => Array(cupos).fill(hora));
const TOTAL_FICHAS = HORARIOS.length;

const horaDeFicha = (ficha) => HORARIOS[ficha - 1] ?? null;

/** Primera ficha libre del día, o null si ya no quedan. Las evaluaciones de incapacidad reducen el cupo. */
function siguienteFicha(usadas, cupo = TOTAL_FICHAS) {
  const ocupadas = new Set(usadas);
  for (let n = 1; n <= cupo; n++) if (!ocupadas.has(n)) return n;
  return null;
}

module.exports = { TOTAL_FICHAS, horaDeFicha, siguienteFicha };
