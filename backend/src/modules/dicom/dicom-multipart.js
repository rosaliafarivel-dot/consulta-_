// Utilidades mínimas para el envoltorio multipart/related que usan
// STOW-RS/WADO-RS — no es multipart/form-data, así que multer no sirve aquí;
// esto es un split manual sobre el boundary declarado en Content-Type.

/** Extrae el boundary de un header Content-Type tipo:
 *  multipart/related; type="application/dicom"; boundary=abc123
 *  (con o sin comillas alrededor del valor del boundary). */
function extraerBoundary(contentType) {
  if (!contentType) return null;
  const match = /boundary="?([^";]+)"?/i.exec(contentType);
  return match ? match[1] : null;
}

/**
 * Parsea un body multipart/related crudo (Buffer) y devuelve un array de
 * `{ headers: Record<string,string>, body: Buffer }`, uno por parte.
 * Ignora el prólogo/epílogo y el terminador final `--boundary--`.
 */
function parsearMultipart(buffer, boundary) {
  const delimitador = Buffer.from(`--${boundary}`, 'ascii');
  const partes = [];
  let inicio = buffer.indexOf(delimitador);
  if (inicio === -1) return partes;

  while (true) {
    const inicioContenido = inicio + delimitador.length;
    // Terminador final: "--boundary--"
    if (buffer.slice(inicioContenido, inicioContenido + 2).toString('ascii') === '--') break;

    // Tras el delimitador viene CRLF, luego cabeceras hasta una línea en blanco.
    let cursor = inicioContenido;
    if (buffer.slice(cursor, cursor + 2).toString('ascii') === '\r\n') cursor += 2;
    else if (buffer[cursor] === 0x0a) cursor += 1;

    const finCabeceras = buffer.indexOf('\r\n\r\n', cursor);
    const finCabecerasLf = buffer.indexOf('\n\n', cursor);
    let separadorLen = 4;
    let idxFinCabeceras = finCabeceras;
    if (idxFinCabeceras === -1 || (finCabecerasLf !== -1 && finCabecerasLf < finCabeceras)) {
      idxFinCabeceras = finCabecerasLf;
      separadorLen = 2;
    }
    if (idxFinCabeceras === -1) break; // parte mal formada, sin fin de cabeceras

    const bloqueCabeceras = buffer.slice(cursor, idxFinCabeceras).toString('ascii');
    const headers = {};
    for (const linea of bloqueCabeceras.split(/\r\n|\n/)) {
      const idx = linea.indexOf(':');
      if (idx === -1) continue;
      headers[linea.slice(0, idx).trim().toLowerCase()] = linea.slice(idx + 1).trim();
    }

    const inicioBody = idxFinCabeceras + separadorLen;
    const siguienteDelimitador = buffer.indexOf(delimitador, inicioBody);
    if (siguienteDelimitador === -1) break;

    // El body de la parte termina justo antes del CRLF que precede al próximo delimitador.
    let finBody = siguienteDelimitador;
    if (buffer.slice(finBody - 2, finBody).toString('ascii') === '\r\n') finBody -= 2;
    else if (buffer[finBody - 1] === 0x0a) finBody -= 1;

    partes.push({ headers, body: buffer.slice(inicioBody, finBody) });

    inicio = siguienteDelimitador;
  }

  return partes;
}

/** Construye el body multipart/related de una respuesta WADO-RS con una sola parte DICOM. */
function construirMultipartUnaParte(bytesDicom, boundary) {
  const inicio = Buffer.from(`--${boundary}\r\nContent-Type: application/dicom\r\n\r\n`, 'ascii');
  const fin = Buffer.from(`\r\n--${boundary}--`, 'ascii');
  return Buffer.concat([inicio, bytesDicom, fin]);
}

module.exports = { extraerBoundary, parsearMultipart, construirMultipartUnaParte };
