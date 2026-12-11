import type { jsPDF } from 'jspdf';
import { MARCO_FOTO, VarianteLetra } from './carnet.config';
import { DatosCarnet } from './carnet.util';

/** Fondos renderizados a partir de las plantillas oficiales para cada afiliado. */
export interface FondoCarnet {
  frente: string;
  reverso: string;
}

export interface RecursosPdf {
  fondoFrente: string;
  fondoReverso: string;
  fondosPorCarnet?: FondoCarnet[];
}

type Doc = jsPDF;
type Color = [number, number, number];

const AZUL: Color = [15, 47, 95];
const ANCHO = 85.6;
const ALTO = 53.98;

function dibujarFoto(doc: Doc, dataUrl: string): void {
  const { x, y, ancho, alto, radio } = MARCO_FOTO;
  const imagen = doc.getImageProperties(dataUrl);
  const escala = Math.max(ancho / imagen.width, alto / imagen.height);
  const anchoImagen = imagen.width * escala;
  const altoImagen = imagen.height * escala;
  doc.saveGraphicsState();
  doc.roundedRect(x, y, ancho, alto, radio, radio, null);
  doc.clip();
  doc.discardPath();
  doc.addImage(dataUrl, imagen.fileType, x + (ancho - anchoImagen) / 2, y + (alto - altoImagen) / 2, anchoImagen, altoImagen);
  doc.restoreGraphicsState();
  doc.setDrawColor(...AZUL);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, ancho, alto, radio, radio, 'S');
}

function dibujarFechas(doc: Doc, datos: DatosCarnet): void {
  const texto = `Fecha de baja: ${datos.fechaBaja || '—'}   ·   Fecha de cesantía: ${datos.fechaCesantia || '—'}`;
  let tam = 6;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...AZUL);
  doc.setFontSize(tam);
  while (doc.getTextWidth(texto) > 79 && tam > 4.5) {
    tam -= 0.25;
    doc.setFontSize(tam);
  }
  doc.text(texto, ANCHO / 2, 30, { align: 'center' });
}

function marcarVistaPrevia(doc: Doc): void {
  doc.saveGraphicsState();
  doc.setGState(doc.GState({ opacity: 0.26 }));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(27);
  doc.setTextColor(42, 58, 99);
  doc.text('VISTA PREVIA', ANCHO / 2, ALTO / 2, { align: 'center', angle: 25 });
  doc.restoreGraphicsState();
}

/** Arma un PDF horizontal de 85,6 × 53,98 mm por cara, en el orden de impresión. */
export function construirPdf(
  JsPdf: typeof jsPDF,
  recursos: RecursosPdf,
  carnets: DatosCarnet[],
  variante: VarianteLetra = 'normal',
  vistaPrevia = false,
): ArrayBuffer {
  if (carnets.length === 0) throw new Error('No hay carnets para imprimir');
  void variante;

  const doc = new JsPdf({ orientation: 'landscape', unit: 'mm', format: [ANCHO, ALTO], compress: true, putOnlyUsedFonts: true });
  doc.setFont('helvetica', 'normal');

  carnets.forEach((datos, indice) => {
    const fondo = recursos.fondosPorCarnet?.[indice];
    if (indice > 0) doc.addPage([ANCHO, ALTO], 'landscape');
    doc.addImage(fondo?.frente ?? recursos.fondoFrente, 'JPEG', 0, 0, ANCHO, ALTO);
    if (datos.fotoDataUrl) dibujarFoto(doc, datos.fotoDataUrl);
    if (vistaPrevia) marcarVistaPrevia(doc);

    doc.addPage([ANCHO, ALTO], 'landscape');
    doc.addImage(fondo?.reverso ?? recursos.fondoReverso, 'JPEG', 0, 0, ANCHO, ALTO);
    dibujarFechas(doc, datos);
    if (vistaPrevia) marcarVistaPrevia(doc);
  });

  doc.setProperties({ title: carnets.length === 1 ? `Carnet ${carnets[0].nombreCompleto}` : 'Carnets', creator: 'integra' });
  return doc.output('arraybuffer');
}
