const ApiError = require('../../utils/api-error');

const normalizar = valor => valor.trim().replace(/[a-z]/g, letra => letra.toUpperCase());
const mensajeHistorico = 'El número de transferencia bancaria ingresado ya fue registrado anteriormente en el sistema. Por motivos de seguridad e integridad financiera, no puede utilizarse nuevamente.';
const mensajeInterno = 'El número de transferencia bancaria ingresado ya se encuentra registrado en esta revisión documental. No está permitido utilizar un mismo comprobante de pago más de una vez.';
const duplicado = (interno = false) => new ApiError(409, 'comprobante_duplicado', interno ? mensajeInterno : mensajeHistorico);
const propietario = (id, tipo, instancia) => `${id}:${tipo}:${instancia}`;

function numero(valor) {
  if (typeof valor !== 'string' || !normalizar(valor) || valor.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(valor.trim())) {
    throw new ApiError(422, 'comprobante_invalido', 'Indique un número de comprobante de hasta 120 caracteres.');
  }
  return valor.trim();
}

async function disponibilidad(db, id, tipo, instancia, comprobante, anterior) {
  const clave = normalizar(numero(comprobante));
  const reserva = await db.reservaComprobante.findUnique({ where: { numero: clave } });
  if (!reserva || (reserva.propietario === propietario(id, tipo, instancia) && anterior && normalizar(anterior) === clave)) return;
  throw duplicado(reserva.propietario.startsWith(`${id}:`) && reserva.propietario !== propietario(id, tipo, instancia));
}

async function reservarVentanilla(tx, id, valor) {
  const comprobante = numero(valor);
  const [{ reservada }] = await tx.$queryRaw`SELECT gestion_reservar_comprobante(${comprobante}, ${`ventanilla:${id}`}, NULL) AS reservada`;
  if (!reservada) throw duplicado();
  return comprobante;
}

function traducirError(error, escrituraComprobante = false) {
  return (escrituraComprobante && error.code === 'P2002') || error.message?.includes('gestion_comprobante_duplicado') ? duplicado() : error;
}

module.exports = { normalizar, numero, disponibilidad, reservarVentanilla, traducirError };
