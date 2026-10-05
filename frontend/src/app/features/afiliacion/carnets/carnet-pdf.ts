import type { jsPDF } from 'jspdf';
import {
  CONTACTO_INSTITUCIONAL, FIRMANTES, LETRAS, MARCO_FOTO, TEXTO_LEGAL, VarianteLetra,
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
  /** Fuentes Saira ExtraCondensed (TTF) en base64. */
  fuentes: { regular: string; semibold: string; bold: string };
}

type Doc = jsPDF;
type Estilo = 'normal' | 'semibold' | 'bold';
type Color = [number, number, number];

const AZUL: Color = [42, 58, 99];
const ROJO: Color = [150, 21, 21];
const NEGRO: Color = [17, 17, 17];
const GRIS: Color = [136, 136, 136];

const ANCHO = 86;
const ALTO = 54;
/** El texto del frente no pasa de acá: a la derecha empieza el marco de la foto. */
const X_IZQ = 2.6;
const X_DER_FRENTE = 60.5;

// ── Texto ────────────────────────────────────────────────────────────

/** Achica la letra hasta que el texto cabe; si ni así, lo corta con puntos suspensivos. */
function ajustar(doc: Doc, texto: string, estilo: Estilo, tam: number, tamMin: number, anchoMax: number): { texto: string; tam: number } {
  doc.setFont('Saira', estilo);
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
  alinear?: 'left' | 'center';
}

/** Dibuja una línea y devuelve el ancho que ocupó (en mm) para encadenar lo que sigue. */
function linea(doc: Doc, texto: string, x: number, y: number, o: OpcionesTexto): number {
  const estilo = o.estilo ?? 'normal';
  const { texto: t, tam } = o.ancho !== undefined
    ? ajustar(doc, texto, estilo, o.tam, o.tamMin ?? o.tam - 1.5, o.ancho)
    : (() => { doc.setFont('Saira', estilo); doc.setFontSize(o.tam); return { texto, tam: o.tam }; })();
  doc.setFont('Saira', estilo);
  doc.setFontSize(tam);
  doc.setTextColor(...(o.color ?? NEGRO));
  const w = doc.getTextWidth(t);
  doc.text(t, o.alinear === 'center' ? x - w / 2 : x, y);
  return w;
}

// ── Frente ───────────────────────────────────────────────────────────

interface Par { etiqueta: string; valor: string | null; rojo?: boolean }

function dibujarFrente(doc: Doc, r: RecursosPdf, d: DatosCarnet, variante: VarianteLetra): void {
  const letras = LETRAS[variante];
  doc.addImage(r.fondoFrente, 'JPEG', 0, 0, ANCHO, ALTO);

  linea(doc, d.tipo === 'asegurado' ? 'CARNET DE ASEGURADO' : 'CARNET DE BENEFICIARIO', X_IZQ, 7.8, { estilo: 'bold', tam: 15, color: AZUL });
  linea(doc, d.rotulo, X_IZQ, 12.9, { estilo: 'semibold', tam: 10, color: AZUL, ancho: 40, tamMin: 7 });

  const GAP = 3;
  const dibujarPares = (y: number, pares: Par[]): void => {
    let x = X_IZQ;
    pares.forEach((p, i) => {
      doc.setFont('Saira', 'semibold');
      doc.setFontSize(letras.etiqueta);
      const wEtiqueta = doc.getTextWidth(p.etiqueta);
      linea(doc, p.etiqueta, x, y, { estilo: 'semibold', tam: letras.etiqueta, color: p.rojo ? ROJO : AZUL });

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
    [{ etiqueta: 'Regional:', valor: d.regional }, { etiqueta: 'T. de sangre:', valor: d.grupoSanguineo, rojo: true }],
    [{ etiqueta: 'Empresa:', valor: d.empresa }],
    [{ etiqueta: 'Nº patronal:', valor: d.numeroPatronal }],
    [{ etiqueta: 'Dirección:', valor: d.direccion }],
    ...(d.telefonoEmergencia ? [[{ etiqueta: 'Contacto de emergencia:', valor: d.telefonoEmergencia }]] : []),
    [{ etiqueta: 'Emitido:', valor: d.emitido }, { etiqueta: 'Válido:', valor: d.valido }],
  ];
  const PASO = 3.75;
  filas.forEach((fila, i) => dibujarPares(18.2 + i * PASO, fila));

  if (d.fotoDataUrl) dibujarFoto(doc, d.fotoDataUrl);
}

/** En una fila de dos pares, el primero no puede comerse todo el ancho: se le deja lugar al segundo. */
function anchoMaximoPar(doc: Doc, par: Par, tam: number, restante: number): number {
  doc.setFont('Saira', 'normal');
  doc.setFontSize(tam);
  // Cabe lo que mide el valor, pero nunca más de la mitad del ancho que queda.
  return Math.min(restante * 0.55, doc.getTextWidth(par.valor ?? '—') + 0.01);
}

function dibujarFoto(doc: Doc, dataUrl: string): void {
  const { x, y, ancho, alto, radio } = MARCO_FOTO;
  const formato = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
  doc.saveGraphicsState();
  doc.roundedRect(x, y, ancho, alto, radio, radio, null);
  doc.clip();
  doc.discardPath();
  doc.addImage(dataUrl, formato, x, y, ancho, alto);
  doc.restoreGraphicsState();
}

// ── Reverso ──────────────────────────────────────────────────────────

const QR_CAJA = { x: 2.6, y: 3.2, lado: 23, relleno: 1.5, radio: 1.2 } as const;
/** Centros de las dos firmas manuscritas que trae el fondo del reverso. */
const CENTROS_FIRMAS = [40.6, 66.8];

function dibujarQr(doc: Doc, texto: string): void {
  const { x, y, lado, relleno, radio } = QR_CAJA;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, lado, lado, radio, radio, 'F');

  const matriz = matrizQr(texto);
  const modulo = (lado - 2 * relleno) / matriz.length;
  doc.setFillColor(0, 0, 0);
  tramosQr(matriz).forEach(({ fila, col, largo }) => {
    doc.rect(x + relleno + col * modulo, y + relleno + fila * modulo, largo * modulo, modulo, 'F');
  });
}

/** Párrafo con el rótulo en negrita al inicio; devuelve la y de la línea siguiente. */
function parrafo(doc: Doc, titulo: string, cuerpo: string, x: number, y: number, ancho: number, tam: number, interlineado: number): number {
  doc.setFont('Saira', 'normal');
  doc.setFontSize(tam);
  const lineas = doc.splitTextToSize(`${titulo} ${cuerpo}`, ancho) as string[];
  lineas.forEach((texto, i) => {
    const yLinea = y + i * interlineado;
    if (i === 0) {
      doc.setFont('Saira', 'bold');
      doc.setTextColor(...AZUL);
      doc.text(titulo, x, yLinea);
      const wTitulo = doc.getTextWidth(`${titulo} `);
      doc.setFont('Saira', 'normal');
      doc.setTextColor(...NEGRO);
      doc.text(texto.slice(titulo.length).replace(/^\s+/, ''), x + wTitulo, yLinea);
    } else {
      doc.setFont('Saira', 'normal');
      doc.setTextColor(...NEGRO);
      doc.text(texto, x, yLinea);
    }
  });
  return y + lineas.length * interlineado;
}

function dibujarReverso(doc: Doc, r: RecursosPdf, d: DatosCarnet): void {
  doc.addImage(r.fondoReverso, 'JPEG', 0, 0, ANCHO, ALTO);

  if (d.qrTexto) {
    dibujarQr(doc, d.qrTexto);
    if (d.qrEtiqueta) {
      linea(doc, d.qrEtiqueta, QR_CAJA.x + QR_CAJA.lado / 2, QR_CAJA.y + QR_CAJA.lado + 3.0, {
        estilo: 'semibold', tam: 6.5, tamMin: 5, color: AZUL, ancho: QR_CAJA.lado, alinear: 'center',
      });
    }
  }

  // Firmas: los nombres van bajo la rúbrica manuscrita del fondo.
  FIRMANTES.forEach((f, i) => {
    linea(doc, f.nombre, CENTROS_FIRMAS[i], 22.4, { tam: 6.8, tamMin: 5, ancho: 25, alinear: 'center' });
    linea(doc, f.cargo, CENTROS_FIRMAS[i], 25.1, { estilo: 'semibold', tam: 6.3, tamMin: 5, color: AZUL, ancho: 25, alinear: 'center' });
  });

  // Nombres: desde x=26 hasta el borde derecho de la tarjeta.
  const X_NOMBRES = 26;
  const X_DER_REVERSO = 83;
  const etiqueta = d.tipo === 'asegurado' ? 'Nombre del titular:' : 'Beneficiario:';
  const wEt = linea(doc, etiqueta, X_NOMBRES, 30.6, { estilo: 'semibold', tam: 8, color: AZUL });
  linea(doc, d.nombreCompleto, X_NOMBRES + wEt + 1.2, 30.6, {
    estilo: 'bold', tam: 9, tamMin: 6, ancho: X_DER_REVERSO - (X_NOMBRES + wEt + 1.2),
  });
  if (d.titularNombre) {
    const wTit = linea(doc, 'Titular:', X_NOMBRES, 34.3, { estilo: 'semibold', tam: 8, color: AZUL });
    linea(doc, d.titularNombre, X_NOMBRES + wTit + 1.2, 34.3, {
      estilo: 'bold', tam: 8.5, tamMin: 6, ancho: X_DER_REVERSO - (X_NOMBRES + wTit + 1.2),
    });
  }

  // Teléfonos institucionales, en una sola línea. Van arriba de y≈38.9 porque más abajo, a la
  // derecha, el fondo trae una franja de color oscuro.
  let x = X_NOMBRES;
  const yTel = d.titularNombre ? 38.0 : 34.4;
  [['Telf. emergencias:', CONTACTO_INSTITUCIONAL.telefonoEmergencias], ['Número fijo:', CONTACTO_INSTITUCIONAL.telefonoFijo]].forEach(([et, valor]) => {
    if (!valor) return;
    const wEtiqueta = linea(doc, et as string, x, yTel, { estilo: 'semibold', tam: 7, color: AZUL });
    const wValor = linea(doc, valor as string, x + wEtiqueta + 1, yTel, { estilo: 'bold', tam: 8 });
    x += wEtiqueta + 1 + wValor + 4;
  });

  // Texto legal, en letra chica, en el rincón libre de abajo a la izquierda.
  parrafo(doc, TEXTO_LEGAL.titulo, TEXTO_LEGAL.cuerpo, X_IZQ, 41.0, 43.8, 5, 1.85);
}

// ── API ──────────────────────────────────────────────────────────────

/**
 * Arma un PDF con dos hojas por carnet (frente y reverso), en el orden en que
 * se imprimen. Con varios carnets queda uno tras otro: titular y beneficiarios.
 */
export function construirPdf(JsPdf: typeof jsPDF, recursos: RecursosPdf, carnets: DatosCarnet[], variante: VarianteLetra = 'normal'): ArrayBuffer {
  if (carnets.length === 0) throw new Error('No hay carnets para imprimir');

  const doc = new JsPdf({ orientation: 'landscape', unit: 'mm', format: [ANCHO, ALTO], compress: true });
  const { regular, semibold, bold } = recursos.fuentes;
  [['Regular', 'normal', regular], ['SemiBold', 'semibold', semibold], ['Bold', 'bold', bold]].forEach(([archivo, estilo, base64]) => {
    doc.addFileToVFS(`Saira-${archivo}.ttf`, base64);
    doc.addFont(`Saira-${archivo}.ttf`, 'Saira', estilo);
  });

  carnets.forEach((d, i) => {
    if (i > 0) doc.addPage([ANCHO, ALTO], 'landscape');
    dibujarFrente(doc, recursos, d, variante);
    doc.addPage([ANCHO, ALTO], 'landscape');
    dibujarReverso(doc, recursos, d);
  });

  doc.setProperties({ title: carnets.length === 1 ? `Carnet ${carnets[0].nombreCompleto}` : 'Carnets', creator: 'integra' });
  return doc.output('arraybuffer');
}
