const ApiError = require('../../utils/api-error');
const permisoPdf = Symbol('emisionDocumental');
const categorias = new Set(['OFICIAL', 'BORRADOR', 'HISTORICO', 'RECIBIDO']);

function autorizarPdf(res, categoria) {
  if (!categorias.has(categoria)) throw new Error('Clasificación documental inválida.');
  res.locals[permisoPdf] = categoria;
}

function controlarEmision(req, res, next) {
  let rechazada = false;
  for (const metodo of ['write', 'end']) {
    const original = res[metodo];
    res[metodo] = function (...argumentos) {
      if (rechazada && res.writableEnded) return metodo === 'write' ? false : res;
      const contenido = argumentos[0];
      const firma = typeof contenido === 'string' ? contenido.slice(0, 5)
        : Buffer.isBuffer(contenido) ? contenido.subarray(0, 5).toString('ascii') : '';
      const pdf = /application\/pdf/i.test(String(res.getHeader('Content-Type') || '')) || firma === '%PDF-' ||
        /\.pdf(?:["';]|$)/i.test(String(res.getHeader('Content-Disposition') || ''));
      if (pdf && !res.locals[permisoPdf]) {
        rechazada = true;
        if (res.headersSent) {
          res.destroy();
          return metodo === 'write' ? false : res;
        }
        res.removeHeader('Content-Type');
        res.removeHeader('Content-Length');
        res.removeHeader('Content-Disposition');
        next(new ApiError(409, 'emision_sin_trazabilidad', 'La descarga requiere una emisión inscrita en el registro documental.'));
        return metodo === 'write' ? false : res;
      }
      return original.apply(this, argumentos);
    };
  }
  next();
}

module.exports = { autorizarPdf, controlarEmision };
