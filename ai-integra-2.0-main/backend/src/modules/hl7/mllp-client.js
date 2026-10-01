// Cliente MLLP (Minimal Lower Layer Protocol) real sobre TCP: envuelve un
// mensaje HL7 v2 con el framing estándar (0x0b inicio, 0x1c 0x0d fin), lo
// envía por socket y espera el ACK del receptor (o agota el timeout).
const net = require('net');

const INICIO = Buffer.from([0x0b]);
const FIN = Buffer.from([0x1c, 0x0d]);

function extraerCodigoMsa(ack) {
  const segmentoMsa = ack.split('\r').find((s) => s.startsWith('MSA'));
  if (!segmentoMsa) return null;
  return segmentoMsa.split('|')[1] || null;
}

/**
 * Envía un mensaje HL7 por MLLP y espera el ACK. Resuelve con el código MSA
 * ('AA'/'AE'/'AR') si el receptor respondió con un ACK bien formado, o con
 * null si respondió pero sin MSA reconocible. Rechaza en error de conexión
 * o si se agota `timeoutMs` sin respuesta.
 */
function enviarMensajeMllp(contenido, { host, puerto, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    if (!host || !puerto) {
      reject(new Error('Configuración de interoperabilidad incompleta: falta host/puerto del receptor MLLP'));
      return;
    }

    const socket = new net.Socket();
    let respuesta = '';
    let liquidado = false;

    const finalizar = (fn, valor) => {
      if (liquidado) return;
      liquidado = true;
      clearTimeout(temporizador);
      socket.destroy();
      fn(valor);
    };

    const temporizador = setTimeout(() => {
      finalizar(reject, new Error(`Tiempo de espera agotado (${timeoutMs}ms) esperando ACK de ${host}:${puerto}`));
    }, timeoutMs);

    socket.once('error', (err) => finalizar(reject, err));

    socket.connect(puerto, host, () => {
      socket.write(Buffer.concat([INICIO, Buffer.from(contenido, 'utf8'), FIN]));
    });

    socket.on('data', (chunk) => {
      respuesta += chunk.toString('utf8');
      if (respuesta.includes('\x1c')) {
        const limpio = respuesta.replace(/[\x0b\x1c\x0d]/g, '');
        finalizar(resolve, extraerCodigoMsa(limpio));
      }
    });
  });
}

module.exports = { enviarMensajeMllp };
