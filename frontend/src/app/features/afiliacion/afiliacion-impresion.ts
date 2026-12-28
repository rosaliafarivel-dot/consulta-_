import { imprimirDocumento } from '../enfermeria/print-document';

type OrientacionImpresion = 'portrait' | 'landscape' | 'a3-landscape';
type OpcionesImpresion = { margen?: string; encabezadoEnContenido?: boolean };

/** Imprime documentos de Afiliación con identidad institucional y margen de página. */
export function imprimirDocumentoAfiliacion(
  titulo: string,
  cuerpo: string,
  orientacion: OrientacionImpresion = 'portrait',
  estilos = '',
  opciones: OpcionesImpresion = {},
): boolean {
  const margen = opciones.margen ?? '14mm';
  const logo = new URL('assets/brand/integra-logo.png', document.baseURI).href;
  const encabezado = `<header class="salida-afiliacion-head">
    <img src="${logo}" alt="INTEGRA · Caja de Salud de Caminos y R.A.">
    <div class="salida-afiliacion-institucion">
      <strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong>
      <span>Sistema institucional INTEGRA · Afiliación</span>
    </div>
  </header>`;

  let documento = cuerpo;
  if (!opciones.encabezadoEnContenido) {
    const raiz = /(<(?:main|article)\b[^>]*>)/i;
    documento = raiz.test(cuerpo)
      ? cuerpo.replace(raiz, `$1${encabezado}`)
      : `<main class="document">${encabezado}${cuerpo}</main>`;
  }

  const estilosInstitucionales = `
    @page{margin:${margen}}
    .salida-afiliacion-head{display:flex;align-items:center;gap:14px;width:100%;margin:0 0 12px;padding:0 0 8px;border-bottom:1px solid #a8a8a8;break-inside:avoid}
    .salida-afiliacion-head img{display:block;width:132px;max-height:38px;object-fit:contain;object-position:left center}
    .salida-afiliacion-institucion{display:grid;gap:3px;color:#1d315d;font-family:Arial,Helvetica,sans-serif}
    .salida-afiliacion-institucion strong{font-size:11px;letter-spacing:.2px}
    .salida-afiliacion-institucion span{font-size:8px;color:#555}
    .document-head.salida-encabezado{grid-template-columns:1.7fr 2fr .8fr;gap:10px}
    .salida-marca{display:flex;align-items:center;gap:8px}
    .salida-marca img{display:block;width:112px;max-height:34px;object-fit:contain;object-position:left center}
    .salida-marca span{display:grid;gap:3px;font-family:Arial,Helvetica,sans-serif}
    .salida-marca strong{font-size:8px;color:#1d315d}
    .salida-marca small{font-size:7px;color:#555}
  `;
  return imprimirDocumento(titulo, documento, orientacion, `${estilos}\n${estilosInstitucionales}`);
}
