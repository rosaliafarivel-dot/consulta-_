/**
 * Reconoce el formato de una imagen por sus primeros bytes y no por lo que
 * declare el cliente: el `Content-Type` y la extensión los pone quien sube el
 * archivo, así que sirven para nada si el objetivo es no guardar ni servir
 * cualquier cosa como si fuera una foto.
 *
 * Devuelve 'image/jpeg' | 'image/png' | 'image/webp', o null si no es ninguna.
 */
function detectarMimeImagen(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';

  const firmaPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (firmaPng.every((b, i) => buffer[i] === b)) return 'image/png';

  // WebP: "RIFF" <tamaño de 4 bytes> "WEBP"
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';

  return null;
}

module.exports = { detectarMimeImagen };
