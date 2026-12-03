import type { jsPDF } from 'jspdf';
import {
  CONTACTO_INSTITUCIONAL, FIRMA_AFILIACIONES, LETRAS, MARCO_FOTO, TEXTO_LEGAL, TipografiaCarnet, VarianteLetra,
} from './carnet.config';
import { DatosCarnet, matrizQr, tramosQr } from './carnet.util';

/**
 * Dibujo del carnet en PDF (86 × 54 mm, una hoja por cara).
 *
 * Es la ÚNICA fuente del carnet: lo que se ve en la vista previa, se descarga y se
 * imprime es este mismo PDF. No toca el DOM ni la red: recibe los recursos ya
 * cargados y el constructor de `jsPDF`, de modo que corre igual en el navegador
 * y en las pruebas (Node).
 */

export interface RecursosPdf {
  /** Fondos JPEG como data URL. */
  fondoFrente: string;
  fondoReverso: string;
  /** Isotipo institucional PNG como data URL. */
  logoCaja: string;
  firmaAfiliaciones?: string;
  /** Fuentes Saira ExtraCondensed (TTF) en base64. */
  fuentes: { regular: string; semibold: string; bold: string };
}

type Doc = jsPDF;
type Estilo = 'normal' | 'semibold' | 'bold';
type Color = [number, number, number];

const AZUL: Color = [42, 58, 99];
const NEGRO: Color = [17, 17, 17];
const GRIS: Color = [136, 136, 136];

const ANCHO = 86;
const ALTO = 54;
/** El texto del frente no pasa de acá: a la derecha empieza el marco de la foto. */
const X_IZQ = 2.6;
const X_DER_FRENTE = 60.5;

/** La credencial institucional muestra las fechas en formato día/mes/año. */
function fechaCredencial(fecha: string): string {
  const coincidencia = fecha.match(/^(\d{4})\s*\/\s*(\d{2})\s*\/\s*(\d{2})$/);
  return coincidencia ? `${coincidencia[3]}/${coincidencia[2]}/${coincidencia[1]}` : fecha;
}

// ── Texto ────────────────────────────────────────────────────────────

function estiloTexto(doc: Doc, estilo: Estilo): void {
  const familia = doc.getFont().fontName;
  doc.setFont(familia, estilo === 'semibold' && familia !== 'Saira' ? 'bold' : estilo);
}

/** Achica la letra hasta que el texto cabe; si ni así, lo corta con puntos suspensivos. */
function ajustar(doc: Doc, texto: string, estilo: Estilo, tam: number, tamMin: number, anchoMax: number): { texto: string; tam: number } {
  estiloTexto(doc, estilo);
  let t = tam;
  doc.setFontSize(t);
  while (doc.getTextWidth(texto) > anchoMax && t > tamMin) {
    t = Math.max(tamMin, t - 0.25);
    doc.setFontSize(t);
  }
  if (doc.getTextWidth(texto) <= anchoMax) return { texto, tam: t };
  let corto = texto;
  while (corto.length > 1 && doc.getTextWidth(`${corto}...`) > anchoMax) corto = corto.slice(0, -1);
  return { texto: `${corto.replace(/\s+$/, '')}...`, tam: t };
}

interface OpcionesTexto {
  estilo?: Estilo;
  tam: number;
  tamMin?: number;
  color?: Color;
  /** Ancho disponible; sin él, el texto se dibuja tal cual. */
  ancho?: number;
  alinear?: 'left' | 'center' | 'right';
}

/** Dibuja una línea y devuelve el ancho que ocupó (en mm) para encadenar lo que sigue. */
function linea(doc: Doc, texto: string, x: number, y: number, o: OpcionesTexto): number {
  const estilo = o.estilo ?? 'normal';
  const { texto: t, tam } = o.ancho !== undefined
    ? ajustar(doc, texto, estilo, o.tam, o.tamMin ?? o.tam - 1.5, o.ancho)
    : { texto, tam: o.tam };
  estiloTexto(doc, estilo);
  doc.setFontSize(tam);
  doc.setTextColor(...(o.color ?? NEGRO));
  const w = doc.getTextWidth(t);
  doc.text(t, x, y, { align: o.alinear ?? 'left' });
  return w;
}

// ── Frente ───────────────────────────────────────────────────────────

interface Par { etiqueta: string; valor: string | null }

function dibujarFrente(doc: Doc, r: RecursosPdf, d: DatosCarnet, variante: VarianteLetra): void {
  const letras = LETRAS[variante];
  doc.addImage(r.fondoFrente, 'JPEG', 0, 0, ANCHO, ALTO);

  // Cabecera como en la credencial escaneada: rótulo destacado, emblema institucional
  // y fotografía reunidos en la mitad derecha.
  linea(doc, d.tipo === 'asegurado' ? 'CARNET DE ASEGURADO' : 'CARNET DE BENEFICIARIO', X_IZQ, 7.6, {
    estilo: 'bold', tam: 13.2, tamMin: 10, color: NEGRO, ancho: 56,
  });
  linea(doc, d.rotulo, X_IZQ, 12.2, { estilo: 'bold', tam: 9, color: NEGRO, ancho: 45, tamMin: 7 });
  if (d.numeroEmision) {
    linea(doc, `N.º ${d.numeroEmision}`, 61, 12.2, {
      estilo: 'bold', tam: 7.4, tamMin: 5.5, color: NEGRO, ancho: 25, alinear: 'right',
    });
  }
  doc.addImage(r.logoCaja, 'PNG', 70.3, 1.8, 8.5, 8.5);
  linea(doc, 'CAJA DE SALUD', 74.5, 12.5, { estilo: 'bold', tam: 5.8, tamMin: 5, color: NEGRO, ancho: 22, alinear: 'center' });
  linea(doc, 'DE CAMINOS Y R.A.', 74.5, 15.1, { estilo: 'bold', tam: 5.8, tamMin: 5, color: NEGRO, ancho: 25, alinear: 'center' });

  const GAP = 2.4;
  const dibujarPares = (y: number, pares: Par[]): void => {
    let x = X_IZQ;
    pares.forEach((p, i) => {
      const wEtiqueta = linea(doc, p.etiqueta, x, y, { estilo: 'bold', tam: letras.etiqueta, color: NEGRO });

      const xValor = x + wEtiqueta + 1.2;
      // El último par de la fila usa todo el ancho que queda; los anteriores, lo que mide su valor.
      const esUltimo = i === pares.length - 1;
      const restante = X_DER_FRENTE - xValor;
      const tieneValor = !!p.valor;
      const w = linea(doc, tieneValor ? (p.valor as string) : '—', xValor, y, {
        tam: letras.valor, tamMin: 5.5, color: tieneValor ? NEGRO : GRIS,
        ancho: esUltimo ? restante : anchoMaximoPar(doc, p, letras.valor, restante),
      });
      x = xValor + w + GAP;
    });
  };

  const filas: Par[][] = [
    [{ etiqueta: 'Nombre:', valor: d.nombreCompleto }],
    [{ etiqueta: 'Matrícula:', valor: d.matricula }, { etiqueta: 'C.I.:', valor: d.documento }],
    [{ etiqueta: 'Regional:', valor: d.regional }, { etiqueta: 'T. de sangre:', valor: d.grupoSanguineo }],
    [{ etiqueta: 'Empresa:', valor: d.empresa }],
    [{ etiqueta: 'Nº patronal:', valor: d.numeroPatronal }],
    [{ etiqueta: 'Emitido:', valor: fechaCredencial(d.emitido) }, { etiqueta: 'Válido:', valor: fechaCredencial(d.valido) }],
    ...(d.telefonoReferencia ? [[{ etiqueta: 'Tel. de referencia:', valor: d.telefonoReferencia }]] : []),
    [{ etiqueta: 'Dirección:', valor: d.direccion }],
  ];
  const PASO = 4.45;
  filas.forEach((fila, i) => dibujarPares(17.2 + i * PASO, fila));

  const { x, y, ancho, alto } = MARCO_FOTO;
  if (d.fotoDataUrl) {
    doc.setFillColor(221, 20, 36);
    doc.rect(x, y, ancho, alto, 'F');
    dibujarFoto(doc, d.fotoDataUrl);
  } else {
    doc.setFillColor(248, 248, 248);
    doc.setDrawColor(180, 180, 180);
    doc.rect(x, y, ancho, alto, 'FD');
    linea(doc, 'SIN FOTO', x + ancho / 2, y + alto / 2 + 1, {
      estilo: 'semibold', tam: 6.5, tamMin: 5, color: GRIS, ancho: ancho - 2, alinear: 'center',
    });
  }
}

/** En una fila de dos pares, el primero no puede comerse todo el ancho: se le deja lugar al segundo. */
function anchoMaximoPar(doc: Doc, par: Par, tam: number, restante: number): number {
  estiloTexto(doc, 'normal');
  doc.setFontSize(tam);
  // Cabe lo que mide el valor, pero nunca más de la mitad del ancho que queda.
  return Math.min(restante * 0.55, doc.getTextWidth(par.valor ?? '—') + 0.01);
}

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
}

// ── Reverso ──────────────────────────────────────────────────────────

const QR_CAJA = { x: 2.6, y: 8.4, lado: 23, radio: 1.2 } as const;
const CENTRO_AFILIACIONES = 40.6;
const FIRMA_MEDICA = { x: 55.7, y: 10.5, ancho: 22.5, alto: 10.2 };

function dibujarQr(doc: Doc, texto: string): void {
  const { x, y, lado, radio } = QR_CAJA;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, lado, lado, radio, radio, 'F');

  const matriz = matrizQr(texto);
  const modulo = lado / (matriz.length + 8);
  const relleno = 4 * modulo;
  doc.setFillColor(0, 0, 0);
  tramosQr(matriz).forEach(({ fila, col, largo }) => {
    doc.rect(x + relleno + col * modulo, y + relleno + fila * modulo, largo * modulo, modulo, 'F');
  });
}

/** Párrafo con el rótulo en negrita al inicio; devuelve la y de la línea siguiente. */
function parrafo(doc: Doc, titulo: string, cuerpo: string, x: number, y: number, ancho: number, tam: number, interlineado: number): number {
  estiloTexto(doc, 'normal');
  doc.setFontSize(tam);
  const lineas = doc.splitTextToSize(`${titulo} ${cuerpo}`, ancho) as string[];
  lineas.forEach((texto, i) => {
    const yLinea = y + i * interlineado;
    if (i === 0) {
      estiloTexto(doc, 'bold');
      doc.setTextColor(...AZUL);
      doc.text(titulo, x, yLinea);
      const wTitulo = doc.getTextWidth(`${titulo} `);
      estiloTexto(doc, 'normal');
      doc.setTextColor(...NEGRO);
      doc.text(texto.slice(titulo.length).replace(/^\s+/, ''), x + wTitulo, yLinea);
    } else {
      estiloTexto(doc, 'normal');
      doc.setTextColor(...NEGRO);
      doc.text(texto, x, yLinea);
    }
  });
  return y + lineas.length * interlineado;
}

function dibujarReverso(doc: Doc, r: RecursosPdf, d: DatosCarnet): void {
  doc.addImage(r.fondoReverso, 'JPEG', 0, 0, ANCHO, ALTO);

  const nombreTitular = d.tipo === 'asegurado' ? d.nombreCompleto : (d.titularNombre ?? d.nombreCompleto);
  const wNombre = linea(doc, 'Nombre titular:', X_IZQ, 6.1, { estilo: 'bold', tam: 7.5, color: NEGRO });
  linea(doc, nombreTitular, X_IZQ + wNombre + 1, 6.1, {
    estilo: 'bold', tam: 7.5, tamMin: 5, color: NEGRO, ancho: 83 - (X_IZQ + wNombre + 1),
  });
  if (d.titularMatricula) {
    linea(doc, `Matrícula del titular: ${d.titularMatricula}`, 30, 10.2, {
      estilo: 'semibold', tam: 7, tamMin: 5, color: AZUL, ancho: 53,
    });
  }

  if (d.qrTexto) {
    dibujarQr(doc, d.qrTexto);
    if (d.qrEtiqueta) {
      linea(doc, d.qrEtiqueta, QR_CAJA.x + QR_CAJA.lado / 2, QR_CAJA.y + QR_CAJA.lado + 2.5, {
        estilo: 'semibold', tam: 6.5, tamMin: 5, color: AZUL, ancho: QR_CAJA.lado, alinear: 'center',
      });
    }
  }

  const rotularFirma = (nombre: string, cargo: string, centro: number): void => {
    linea(doc, nombre, centro, 22.4, { tam: 6.8, tamMin: 5, ancho: 25, alinear: 'center' });
    linea(doc, cargo, centro, 25.1, { estilo: 'semibold', tam: 6.3, tamMin: 5, color: AZUL, ancho: 25, alinear: 'center' });
  };
  doc.setFillColor(253, 253, 253);
  doc.rect(30.3, 10.5, 22.4, 10.2, 'F');
  doc.setDrawColor(...AZUL);
  doc.setLineWidth(0.12);
  if (r.firmaAfiliaciones) {
    const imagen = doc.getImageProperties(r.firmaAfiliaciones);
    const escala = Math.min(22 / imagen.width, 9.8 / imagen.height);
    const ancho = imagen.width * escala;
    const alto = imagen.height * escala;
    doc.addImage(r.firmaAfiliaciones, 'PNG', CENTRO_AFILIACIONES - ancho / 2, 15.5 - alto / 2, ancho, alto);
  } else {
    doc.line(31, 20.4, 50.2, 20.4);
  }
  rotularFirma(FIRMA_AFILIACIONES.nombre, FIRMA_AFILIACIONES.cargo, CENTRO_AFILIACIONES);
  linea(doc, FIRMA_AFILIACIONES.documento, CENTRO_AFILIACIONES, 27.6, {
    estilo: 'semibold', tam: 6.3, tamMin: 5, color: AZUL, ancho: 25, alinear: 'center',
  });
  // Se cubre la rúbrica médica histórica de la plantilla, incluso si falta configurar la regional.
  const marco = FIRMA_MEDICA;
  doc.setFillColor(253, 253, 253);
  doc.rect(marco.x, marco.y, marco.ancho, marco.alto, 'F');
  if (d.firmaRegional) {
    const { firmaDataUrl, jefeMedico } = d.firmaRegional;
    const imagen = doc.getImageProperties(firmaDataUrl);
    const escala = Math.min(marco.ancho / imagen.width, marco.alto / imagen.height);
    const ancho = imagen.width * escala;
    const alto = imagen.height * escala;
    doc.addImage(firmaDataUrl, imagen.fileType,
      marco.x + (marco.ancho - ancho) / 2, marco.y + (marco.alto - alto) / 2, ancho, alto);
    rotularFirma(jefeMedico, 'Jefe Médico', marco.x + marco.ancho / 2);
  }

  // Teléfonos institucionales al pie de la credencial, sobre la franja naranja.
  let x = X_IZQ;
  const yTel = 49.2;
  [['Telf. emergencias:', CONTACTO_INSTITUCIONAL.telefonoEmergencias], ['Número fijo:', CONTACTO_INSTITUCIONAL.telefonoFijo]].forEach(([et, valor]) => {
    if (!valor) return;
    const wEtiqueta = linea(doc, et as string, x, yTel, { estilo: 'semibold', tam: 7, color: AZUL });
    const wValor = linea(doc, valor as string, x + wEtiqueta + 1, yTel, { estilo: 'bold', tam: 8 });
    x += wEtiqueta + 1 + wValor + 4;
  });

  // Texto legal, en letra chica, en el rincón libre de abajo a la izquierda.
  parrafo(doc, TEXTO_LEGAL.titulo, TEXTO_LEGAL.cuerpo, X_IZQ, 37.1, 81, 4.8, 1.8);
}

// ── API ──────────────────────────────────────────────────────────────

/**
 * Arma un PDF con dos hojas por carnet (frente y reverso), en el orden en que
 * se imprimen. Con varios carnets queda uno tras otro: titular y beneficiarios.
 */
export function construirPdf(
  JsPdf: typeof jsPDF, recursos: RecursosPdf, carnets: DatosCarnet[], variante: VarianteLetra = 'normal', vistaPrevia = false,
  tipografia: TipografiaCarnet = 'Saira',
): ArrayBuffer {
  if (carnets.length === 0) throw new Error('No hay carnets para imprimir');

  const doc = new JsPdf({ orientation: 'landscape', unit: 'mm', format: [ANCHO, ALTO], compress: true, putOnlyUsedFonts: true });
  if (tipografia === 'Saira') {
    const { regular, semibold, bold } = recursos.fuentes;
    [['Regular', 'normal', regular], ['SemiBold', 'semibold', semibold], ['Bold', 'bold', bold]].forEach(([archivo, estilo, base64]) => {
      doc.addFileToVFS(`Saira-${archivo}.ttf`, base64);
      doc.addFont(`Saira-${archivo}.ttf`, 'Saira', estilo);
    });
  }
  doc.setFont(tipografia, 'normal');

  carnets.forEach((d, i) => {
    if (i > 0) doc.addPage([ANCHO, ALTO], 'landscape');
    dibujarFrente(doc, recursos, d, variante);
    if (vistaPrevia) marcarVistaPrevia(doc);
    doc.addPage([ANCHO, ALTO], 'landscape');
    dibujarReverso(doc, recursos, d);
    if (vistaPrevia) marcarVistaPrevia(doc);
  });

  doc.setProperties({ title: carnets.length === 1 ? `Carnet ${carnets[0].nombreCompleto}` : 'Carnets', creator: 'integra' });
  return doc.output('arraybuffer');
}

function marcarVistaPrevia(doc: Doc): void {
  doc.saveGraphicsState();
  doc.setGState(doc.GState({ opacity: 0.26 }));
  estiloTexto(doc, 'bold');
  doc.setFontSize(27);
  doc.setTextColor(...AZUL);
  doc.text('VISTA PREVIA', ANCHO / 2, ALTO / 2, { align: 'center', angle: 25 });
  doc.restoreGraphicsState();
}
