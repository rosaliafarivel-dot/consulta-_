import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import qrcode from 'qrcode-generator';
import { anchoEnModulos, caracteresInvalidos, codificarCode39 } from '../utils/code39';
import { ActivoAsignacion, ActivoCustodio, ActivoFijo, ActivoSalida, MOTIVO_SALIDA_UI } from '../../core/models/activo.model';

/** Lo mínimo que necesitan los formularios de un activo (sirve tanto el listado como la ficha). */
export interface ActivoParaActa {
  codigo: string;
  nombre: string;
  marca?: string | null;
  modelo?: string | null;
  serie?: string | null;
  calidad: string;
  descripcion?: string | null;
  categoria?: string | null;
  fechaAsignacion?: string | null;
}

const FINALIDAD_CUSTODIA =
  'Para informar a la Unidad de Activos Fijos quien sera el funcionario Responsable de los bienes detallados y cual sera su ' +
  'ubicacion fisica dentro de la CSC (Dependencia Especifica).';

const FINALIDAD_SALIDA =
  'Dejar constancia de la salida temporal de un bien de Activos Fijos, sin que esto implique un cambio de custodio: ' +
  'el responsable sigue siendo el mismo funcionario hasta que el bien regrese.';

const GLOSA = [
  'Utilizara con RESPONSABILIDAD los Equipos Portatiles (Notebook, Proyectores Multimedia, otros), ya que en caso de perdida, tendra que restituir dicho bien.',
  'Sera responsable del uso y resguardo de todos los bienes detallados y asignados en su Acta Personal.',
  'Cuidara que estos Bienes esten destinados exclusivamente para fines institucionales.',
  'Adoptara todas las medidas posibles para que estos Bienes no esten expuestos a situaciones de deterioro, daño, robo o hurto.',
  'Velara por que estos Bienes no sean sometidos a usos inadecuados o negligentes que deriven en su perdida o destruccion, ya que, inmediatamente, tendra que restituir a la C.S.C. el valor total de los bienes afectados.',
  'Solicitara, oportunamente, el mantenimiento preventivo de estos Bienes cada vez que fuera necesario (vehiculos o maquinarias especializadas).',
  'Asimismo, antes de reasignar o cambiar de ubicacion fisica estos Bienes, solicitara autorizacion a la Unidad de Activos Fijos, mediante los formularios explicados de esta Unidad.'
];

type Columna = { titulo: string; ancho: number; alinear?: 'left' | 'center' };
type Firma = { rol: string; cargo: string };

const IMAGENES = {
  marca: { url: 'assets/activos/marca-agua.jpg', formato: 'JPEG' },
  izquierdo: { url: 'assets/activos/logo-izquierdo.jpg', formato: 'JPEG' },
  derecho: { url: 'assets/activos/logo-derecho.png', formato: 'PNG' }
} as const;

const MARGEN = 10;
const ANCHO = 190;
const LIMITE_PAGINA = 282;

/**
 * Formularios oficiales de la Unidad de Activos Fijos (FORM-01-CSC-UAF y FORM-02-CSC-UAF),
 * reproducidos de SIACFI con el mismo contenido y la misma estructura: encabezado con logos,
 * secciones numeradas, glosa de responsabilidad y cuadros de firma.
 */
@Injectable({ providedIn: 'root' })
export class PdfActivosService {
  private imagenes = new Map<string, string>();

  // ── Formularios ──────────────────────────────────────────────

  /** ACTA DE ASIGNACION: lo que recibe un custodio (uno o varios activos). */
  async actaAsignacion(
    custodio: ActivoCustodio,
    activos: ActivoParaActa[],
    opciones: { tipo?: string | null; fecha?: string | Date | null; observaciones?: string | null } = {}
  ): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'ACTA DE ASIGNACION', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fecha(doc, y, opciones.fecha);
    y = this.motivo(doc, y, 'MOTIVO DE LA ASIGNACION DEL BIEN', opciones.tipo);
    y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', custodio.nombreCompleto, 80],
      ['C.I. DEL CUSTODIO:', custodio.ci || '—', 60],
      ['UNIDAD/REGIONAL:', custodio.area || '—', 80]
    ]);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGO');
    y = this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'CODIGO DEL ACTIVO', ancho: 22, alinear: 'center' },
      { titulo: 'DESCRIPCION DEL BIEN', ancho: 58 },
      { titulo: 'NUMERO DE SERIE', ancho: 35, alinear: 'center' },
      { titulo: 'ESTADO DEL BIEN', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 45 }
    ], activos.map((a, i) => [String(i + 1), a.codigo, this.descripcion(a), a.serie || '', a.calidad, '']));
    y = this.observaciones(doc, y, opciones.observaciones);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUE CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' }
    ]);
    doc.save(this.nombreArchivo('acta-asignacion', custodio.apellido || custodio.nombre));
  }

  /** ACTA DE DEVOLUCION: el custodio anterior devuelve el bien. */
  async actaDevolucion(datos: {
    activo: ActivoParaActa;
    custodioAnterior: string | null;
    encargado: string | null;
    area: string | null;
    tipo?: string | null;
    fecha?: string | Date | null;
    observaciones?: string | null;
  }): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'ACTA DE DEVOLUCION', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fecha(doc, y, datos.fecha);
    y = this.motivo(doc, y, 'MOTIVO DE LA DEVOLUCION DEL BIEN', datos.tipo);
    y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO ANTERIOR:', datos.custodioAnterior || '—', 80],
      ['NOMBRE DEL ENCARGADO DE ACTIVOS:', datos.encargado || '—', 80],
      ['UNIDAD/REGIONAL DEL CUSTODIO:', datos.area || '—', 80]
    ], 52);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGO');
    y = this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'CODIGO ACTIVO', ancho: 20, alinear: 'center' },
      { titulo: 'DESCRIPCION', ancho: 45 },
      { titulo: 'MARCA', ancho: 25, alinear: 'center' },
      { titulo: 'MODELO', ancho: 25, alinear: 'center' },
      { titulo: 'SERIE', ancho: 25, alinear: 'center' },
      { titulo: 'ESTADO', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 20 }
    ], [['1', datos.activo.codigo, this.descripcion(datos.activo), datos.activo.marca || '', datos.activo.modelo || '', datos.activo.serie || '', datos.activo.calidad, '']]);
    y = this.observaciones(doc, y, datos.observaciones);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUE CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' }
    ]);
    doc.save(this.nombreArchivo('acta-devolucion', datos.activo.codigo));
  }

  /** ACTA DE BAJA DE ACTIVO. */
  async actaBaja(activo: Pick<ActivoFijo, 'codigo' | 'nombre' | 'descripcion' | 'calidad' | 'categoria' | 'custodio' | 'fechaBaja' | 'fechaTransferencia' | 'motivoBaja'>): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'ACTA DE BAJA DE ACTIVO', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fecha(doc, y, activo.fechaBaja || activo.fechaTransferencia);
    y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', activo.custodio?.nombreCompleto || 'No asignado', 80],
      ['UNIDAD/REGIONAL:', activo.custodio?.area || '—', 80]
    ]);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGO');
    y = this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'CODIGO DEL ACTIVO', ancho: 22, alinear: 'center' },
      { titulo: 'DESCRIPCION DEL BIEN', ancho: 55 },
      { titulo: 'NOMBRE', ancho: 38, alinear: 'center' },
      { titulo: 'ESTADO DEL BIEN', ancho: 20, alinear: 'center' },
      { titulo: 'CATEGORIA', ancho: 45, alinear: 'center' }
    ], [['1', activo.codigo, activo.descripcion || '', activo.nombre, activo.calidad, activo.categoria || 'No especificado']]);
    y = this.observaciones(doc, y, activo.motivoBaja);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'APRUEBO BAJA', cargo: 'RESPONSABLE DE ACTIVOS' },
      { rol: 'APRUEBO BAJA', cargo: 'ENCARGADO DE OFICINA NACIONAL' }
    ]);
    doc.save(this.nombreArchivo('acta-baja', activo.codigo));
  }

  /** COMPROBANTE DE SALIDA (FORM-02): constancia de salida temporal; el custodio no cambia. */
  async comprobanteSalida(
    salida: Pick<ActivoSalida, 'motivo' | 'destino' | 'fechaSalida' | 'fechaRetornoEstimada' | 'estadoAnterior' | 'observaciones'>,
    activo: { codigo: string; nombre: string; serie?: string | null; descripcion?: string | null },
    custodio: ActivoCustodio | null
  ): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'COMPROBANTE DE SALIDA', 'FORM-02-CSC-UAF', FINALIDAD_SALIDA);
    y = this.fecha(doc, y, salida.fechaSalida, true);
    y = this.seccion(doc, y, '1)  DATOS DE LA SALIDA');
    y = this.campos(doc, y, [
      ['MOTIVO:', MOTIVO_SALIDA_UI[salida.motivo] || salida.motivo, 60],
      ['DESTINO:', salida.destino || '—', 120],
      ['RETORNO ESTIMADO:', salida.fechaRetornoEstimada ? this.fechaCorta(salida.fechaRetornoEstimada, true) : 'No especificado', 60]
    ], 38);
    y = this.seccion(doc, y, '2)  CUSTODIO ACTUAL (no cambia con esta salida)');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', custodio?.nombreCompleto || 'Sin asignar', 80],
      ['AREA:', custodio?.area || '—', 80]
    ], 38);
    y = this.seccion(doc, y, '3)  DETALLE DEL BIEN');
    y = this.tabla(doc, y, [
      { titulo: 'CODIGO DEL ACTIVO', ancho: 30, alinear: 'center' },
      { titulo: 'DESCRIPCION DEL BIEN', ancho: 85 },
      { titulo: 'NUMERO DE SERIE', ancho: 35, alinear: 'center' },
      { titulo: 'ESTADO ANTERIOR', ancho: 40, alinear: 'center' }
    ], [[activo.codigo, activo.descripcion || activo.nombre, activo.serie || '', salida.estadoAnterior || '']]);
    if (salida.observaciones) y = this.observaciones(doc, y, salida.observaciones, '4)  OBSERVACIONES');
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGA', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'RECIBE', cargo: 'UNIDAD DE ACTIVOS FIJOS' }
    ]);
    doc.save(this.nombreArchivo('comprobante-salida', activo.codigo));
  }

  /** INFORME DE ACTIVOS ASIGNADOS: todo lo que un custodio tiene a su cargo. */
  async informeAsignados(custodio: ActivoCustodio, activos: ActivoParaActa[]): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'INFORME DE ACTIVOS ASIGNADOS', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fecha(doc, y, new Date(), true);
    y = this.seccion(doc, y, '1) CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', custodio.nombreCompleto, 80],
      ['UNIDAD/REGIONAL:', custodio.area || '—', 80]
    ]);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGO');
    y = this.tabla(doc, y, [
      { titulo: 'CODIGO', ancho: 20, alinear: 'center' },
      { titulo: 'NOMBRE', ancho: 40 },
      { titulo: 'FECHA DE ASIGNACION', ancho: 25, alinear: 'center' },
      { titulo: 'CALIDAD', ancho: 15, alinear: 'center' },
      { titulo: 'CATEGORIA', ancho: 40 },
      { titulo: 'DESCRIPCION', ancho: 50 }
    ], activos.map(a => [a.codigo, a.nombre, a.fechaAsignacion ? this.fechaCorta(a.fechaAsignacion) : '', a.calidad, a.categoria || '', a.descripcion || '']));
    y = this.observaciones(doc, y, null);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUE CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' }
    ]);
    doc.save(this.nombreArchivo('informe-asignados', custodio.apellido || custodio.nombre));
  }

  /** Historial de custodia de un solo activo (el «reporte por parámetro» de SIACFI). */
  async historialActivo(activo: { codigo: string; nombre: string }, asignaciones: ActivoAsignacion[]): Promise<void> {
    const doc = await this.nuevoDocumento();
    let y = this.encabezado(doc, 'HISTORIAL DE CUSTODIA', 'FORM-01-CSC-UAF', 'Detalle de todas las asignaciones y transferencias de custodio de un activo fijo.');
    y = this.fecha(doc, y, new Date(), true);
    y = this.campos(doc, y, [
      ['CODIGO DEL ACTIVO:', activo.codigo, 60],
      ['NOMBRE DEL ACTIVO:', activo.nombre, 110]
    ], 38);
    y = this.seccion(doc, y, 'ASIGNACIONES');
    const orden = [...asignaciones].sort((a, b) => a.id - b.id);
    this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'EMPLEADO ASIGNADO', ancho: 45 },
      { titulo: 'EMPLEADO ANTERIOR', ancho: 40 },
      { titulo: 'OBSERVACIONES', ancho: 35 },
      { titulo: 'FECHA DE ASIGNACION', ancho: 30, alinear: 'center' },
      { titulo: 'FECHA DE DEVOLUCION', ancho: 30, alinear: 'center' }
    ], orden.map((a, i) => [
      String(i + 1), a.custodio?.nombreCompleto || `Custodio #${a.custodioId}`, a.custodioAnterior || '', a.observaciones || '',
      this.fechaCorta(a.fechaAsignacion), a.fechaDevolucion ? this.fechaCorta(a.fechaDevolucion) : 'Vigente'
    ]));
    doc.save(this.nombreArchivo('historial', activo.codigo));
  }

  /** Resumen de Activos Fijos por grupo contable (horizontal). */
  async resumenPorGrupo(filas: { nombre: string; cantidad: number }[], titulo2 = 'Ordenado por grupo contable'): Promise<void> {
    const doc = await this.nuevoDocumento('l');
    await this.marcaDeAgua(doc);
    await this.logos(doc, { izquierdo: [235, 10, 30, 30], derecho: [20, 10, 26, 30] });
    doc.setFont('helvetica', 'bold').setFontSize(20);
    doc.text('Resumen de Activos Fijos por grupo', 148.5, 20, { align: 'center' });
    doc.text(titulo2, 148.5, 30, { align: 'center' });
    doc.setFont('helvetica', 'normal').setFontSize(7);
    doc.text(`Fecha y hora de impresion: ${this.fechaHora(new Date())}`, 280, 45, { align: 'right' });

    let y = 52;
    const cabecera = () => {
      doc.setFont('helvetica', 'bold').setFontSize(12);
      doc.text('Grupo contable', 20, y);
      doc.text('Cantidad de activos', 120, y);
      y += 8;
    };
    cabecera();
    let total = 0;
    for (const f of filas) {
      if (y > 195) { doc.addPage('a4', 'l'); await this.marcaDeAgua(doc); y = 20; cabecera(); }
      doc.setFont('helvetica', 'normal').setFontSize(9).text(f.nombre, 20, y);
      doc.setFont('helvetica', 'bold').text(String(f.cantidad), 120, y);
      total += f.cantidad;
      y += 7;
    }
    y += 3;
    doc.setFont('helvetica', 'bold').setFontSize(12);
    doc.text('Total de activos', 20, y);
    doc.text(String(total), 120, y);
    doc.save(this.nombreArchivo('resumen-por-grupo', 'activos'));
  }

  // ── Etiqueta QR ──────────────────────────────────────────────

  etiquetaQr(activo: Pick<ActivoFijo, 'codigo' | 'nombre'>): void {
    const qr = qrcode(0, 'M');
    qr.addData(activo.codigo);
    qr.make();

    const doc = new jsPDF({ unit: 'mm', format: [70, 40], orientation: 'landscape' });
    const celdas = qr.getModuleCount();
    const tam = 30;
    const paso = tam / celdas;
    for (let f = 0; f < celdas; f++) {
      for (let c = 0; c < celdas; c++) {
        if (qr.isDark(f, c)) doc.rect(4 + c * paso, 5 + f * paso, paso, paso, 'F');
      }
    }
    doc.setFontSize(10).setFont('helvetica', 'bold').text(activo.codigo, 38, 14);
    doc.setFontSize(7).setFont('helvetica', 'normal').text(doc.splitTextToSize(activo.nombre, 29) as string[], 38, 20);
    doc.save(this.nombreArchivo('etiqueta-qr', activo.codigo));
  }

  /** Etiqueta con código de barras Code 39 (para lectores de barras). Devuelve false si el código no se puede representar. */
  etiquetaCodigoBarras(activo: Pick<ActivoFijo, 'codigo' | 'nombre'>): boolean {
    if (caracteresInvalidos(activo.codigo).length) return false;
    const elementos = codificarCode39(activo.codigo);
    const doc = new jsPDF({ unit: 'mm', format: [70, 40], orientation: 'landscape' });
    const disponible = 62;
    const modulo = Math.min(0.4, disponible / anchoEnModulos(elementos));
    let x = (70 - anchoEnModulos(elementos) * modulo) / 2;
    for (const e of elementos) {
      const w = e.ancho * modulo;
      if (e.barra) doc.rect(x, 4, w, 18, 'F');
      x += w;
    }
    doc.setFont('helvetica', 'bold').setFontSize(10).text(`*${activo.codigo.toUpperCase()}*`, 35, 27, { align: 'center' });
    doc.setFont('helvetica', 'normal').setFontSize(7);
    doc.text(doc.splitTextToSize(activo.nombre, 62).slice(0, 2) as string[], 35, 32, { align: 'center' });
    doc.save(this.nombreArchivo('codigo-barras', activo.codigo));
    return true;
  }

  // ── Piezas comunes del formulario ────────────────────────────

  private async nuevoDocumento(orientacion: 'p' | 'l' = 'p'): Promise<jsPDF> {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: orientacion });
    // Las tres imágenes se cargan una sola vez; el resto del dibujo es síncrono.
    await Promise.all((Object.keys(IMAGENES) as (keyof typeof IMAGENES)[]).map(k => this.cargarImagen(k)));
    if (orientacion === 'p') await this.marcaDeAgua(doc);
    return doc;
  }

  private async cargarImagen(clave: keyof typeof IMAGENES): Promise<string> {
    const guardada = this.imagenes.get(clave);
    if (guardada) return guardada;
    const respuesta = await fetch(IMAGENES[clave].url);
    const blob = await respuesta.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result as string);
      lector.onerror = () => reject(lector.error);
      lector.readAsDataURL(blob);
    });
    this.imagenes.set(clave, dataUrl);
    return dataUrl;
  }

  /** Marca de agua centrada y muy tenue, para que no tape el texto. */
  private async marcaDeAgua(doc: jsPDF): Promise<void> {
    const ancho = doc.internal.pageSize.getWidth();
    const alto = doc.internal.pageSize.getHeight();
    const lado = 80;
    const d = doc as any;
    d.saveGraphicsState();
    d.setGState(new d.GState({ opacity: 0.07 }));
    doc.addImage(await this.cargarImagen('marca'), IMAGENES.marca.formato, (ancho - lado) / 2, (alto - lado) / 2, lado, lado);
    d.restoreGraphicsState();
  }

  private async logos(doc: jsPDF, pos: { izquierdo: number[]; derecho: number[] }): Promise<void> {
    const [xi, yi, wi, hi] = pos.izquierdo;
    const [xd, yd, wd, hd] = pos.derecho;
    doc.addImage(await this.cargarImagen('izquierdo'), IMAGENES.izquierdo.formato, xi, yi, wi, hi);
    doc.addImage(await this.cargarImagen('derecho'), IMAGENES.derecho.formato, xd, yd, wd, hd);
  }

  private encabezado(doc: jsPDF, titulo: string, formulario: string, finalidad: string): number {
    // Los logos ya están en memoria: nuevoDocumento() los precarga.
    const izquierdo = this.imagenes.get('izquierdo');
    const derecho = this.imagenes.get('derecho');
    if (izquierdo) doc.addImage(izquierdo, IMAGENES.izquierdo.formato, 10, 10, 30, 30);
    if (derecho) doc.addImage(derecho, IMAGENES.derecho.formato, 185, 10, 18, 20.6);

    doc.setFont('helvetica', 'bold').setFontSize(18).text(titulo, 105, 18, { align: 'center' });
    doc.setFontSize(9).text('Finalidad:', 45, 26);
    doc.setFont('helvetica', 'normal').setFontSize(7);
    doc.text(doc.splitTextToSize(finalidad, 120) as string[], 61, 26);

    doc.setFont('helvetica', 'bold').setFontSize(12).text(formulario, 200, 44, { align: 'right' });
    doc.setLineWidth(0.3).line(MARGEN, 46, 200, 46);
    doc.line(MARGEN, 47.5, 200, 47.5);
    return 54;
  }

  private fecha(doc: jsPDF, y: number, valor?: string | Date | null, conHora = false): number {
    doc.setFont('helvetica', 'bold').setFontSize(10).text('FECHA:', MARGEN, y);
    doc.setFont('helvetica', 'normal').text(valor ? (conHora ? this.fechaHora(new Date(valor)) : this.fechaCorta(valor)) : this.fechaCorta(new Date()), MARGEN + 17, y);
    return y + 6;
  }

  /** Cuadro de motivo con las tres casillas del formulario (se marca X en la que corresponde). */
  private motivo(doc: jsPDF, y: number, titulo: string, tipo?: string | null): number {
    doc.setFont('helvetica', 'bold').setFontSize(8).setFillColor(220, 220, 220);
    doc.rect(MARGEN, y, 105, 7, 'FD');
    doc.text(titulo, MARGEN + 52.5, y + 4.8, { align: 'center' });
    y += 7;
    const casillas: [string, boolean, number][] = [
      ['ASIGNACION', tipo === 'ASIGNACION', 30],
      ['TRANSFERENCIA PRESTAMO', tipo === 'TRANSFERENCIA', 32],
      ['ADQUISICION NUEVA', !!tipo && tipo !== 'ASIGNACION' && tipo !== 'TRANSFERENCIA', 28]
    ];
    let x = MARGEN;
    doc.setFontSize(6.5).setFillColor(255, 255, 255);
    for (const [texto, marcada, ancho] of casillas) {
      doc.setFont('helvetica', 'bold');
      doc.rect(x, y, ancho, 8);
      doc.text(doc.splitTextToSize(texto, ancho - 3) as string[], x + ancho / 2, y + (texto.length > 14 ? 3.3 : 4.9), { align: 'center' });
      x += ancho;
      doc.rect(x, y, 5, 8);
      if (marcada) doc.text('X', x + 2.5, y + 5.2, { align: 'center' });
      x += 5;
    }
    return y + 10;
  }

  private seccion(doc: jsPDF, y: number, texto: string): number {
    y = this.salto(doc, y, 20);
    doc.setFont('helvetica', 'bold').setFontSize(10).setFillColor(220, 220, 220);
    doc.rect(MARGEN, y, ANCHO, 6, 'FD');
    doc.text(texto, MARGEN + 2, y + 4.4);
    doc.setFillColor(255, 255, 255);
    return y + 9;
  }

  /** Pares «etiqueta: valor» con el valor dentro de un recuadro, como en el formulario. */
  private campos(doc: jsPDF, y: number, filas: [string, string, number][], anchoEtiqueta = 36): number {
    for (const [etiqueta, valor, ancho] of filas) {
      y = this.salto(doc, y, 10);
      doc.setFont('helvetica', 'normal').setFontSize(7).text(etiqueta, MARGEN, y + 4.3);
      doc.rect(MARGEN + anchoEtiqueta, y, ancho, 6);
      const linea = doc.splitTextToSize(valor || '—', ancho - 2)[0] as string;
      doc.text(linea, MARGEN + anchoEtiqueta + 1.5, y + 4.2);
      y += 8;
    }
    return y + 1;
  }

  private tabla(doc: jsPDF, y: number, columnas: Columna[], filas: string[][]): number {
    const cabecera = () => {
      doc.setFont('helvetica', 'bold').setFontSize(8);
      const lineas = columnas.map(c => doc.splitTextToSize(c.titulo, c.ancho - 2) as string[]);
      const alto = Math.max(8, Math.max(...lineas.map(l => l.length)) * 3.6 + 2);
      let x = MARGEN;
      columnas.forEach((c, i) => {
        doc.rect(x, y, c.ancho, alto);
        const bloque = lineas[i].length * 3.6;
        doc.text(lineas[i], x + c.ancho / 2, y + (alto - bloque) / 2 + 3, { align: 'center' });
        x += c.ancho;
      });
      y += alto;
    };
    cabecera();
    doc.setFont('helvetica', 'normal').setFontSize(7);
    for (const fila of filas) {
      const lineas = fila.map((t, i) => doc.splitTextToSize(t ?? '', columnas[i].ancho - 2) as string[]);
      const alto = Math.max(9, Math.max(...lineas.map(l => l.length)) * 3.2 + 3);
      if (y + alto > LIMITE_PAGINA) {
        doc.addPage();
        this.marcaDeAguaSync(doc);
        y = 20;
        cabecera();
        doc.setFont('helvetica', 'normal').setFontSize(7);
      }
      let x = MARGEN;
      columnas.forEach((c, i) => {
        doc.rect(x, y, c.ancho, alto);
        if (c.alinear === 'center') doc.text(lineas[i], x + c.ancho / 2, y + 4.5, { align: 'center' });
        else doc.text(lineas[i], x + 1.5, y + 4.5);
        x += c.ancho;
      });
      y += alto;
    }
    return y + 5;
  }

  private observaciones(doc: jsPDF, y: number, texto?: string | null, titulo = '3)  OBSERVACIONES'): number {
    y = this.seccion(doc, y, titulo);
    doc.setFont('helvetica', 'normal').setFontSize(8);
    const lineas = texto ? (doc.splitTextToSize(texto, ANCHO - 4) as string[]) : [];
    const alto = Math.max(10, lineas.length * 4 + 4);
    y = this.salto(doc, y, alto);
    doc.setLineWidth(0.3).rect(MARGEN, y, ANCHO, alto);
    if (lineas.length) doc.text(lineas, MARGEN + 2, y + 5);
    return y + alto + 5;
  }

  private glosa(doc: jsPDF, y: number): number {
    y = this.salto(doc, y, 78);
    doc.setFont('helvetica', 'bold').setFontSize(10).setFillColor(220, 220, 220);
    doc.rect(MARGEN, y, ANCHO, 6, 'FD');
    doc.text('GLOSA DE RESPONSABILIDAD', 105, y + 4.4, { align: 'center' });
    y += 10;
    doc.setFont('helvetica', 'normal').setFontSize(8);
    doc.text('El funcionario que suscribe como Custodio de Bienes, declara conocer las siguientes disposiciones institucionales, con lo cual se compromete', MARGEN, y);
    doc.text('a respetarlas y aplicarlas durante todo su desempeño dentro o fuera de las dependencias de la Caja de Salud de Caminos:', MARGEN, y + 4);
    y += 8;
    const inicio = y;
    doc.setFontSize(6.5);
    y += 3;
    GLOSA.forEach((texto, i) => {
      const lineas = doc.splitTextToSize(texto, ANCHO - 12) as string[];
      doc.setFont('helvetica', 'bold').text(`${i + 1})`, MARGEN + 2, y);
      doc.setFont('helvetica', 'normal').text(lineas, MARGEN + 8, y);
      y += lineas.length * 3 + 1.5;
    });
    doc.setLineWidth(0.5).rect(MARGEN, inicio, ANCHO, y - inicio);
    doc.setLineWidth(0.2);
    return y + 3;
  }

  private firmas(doc: jsPDF, y: number, firmas: Firma[]): void {
    const anchoCaja = 60;
    const altoRotulo = 12;
    const altoCaja = 25;
    y = this.salto(doc, y + 2, altoRotulo + altoCaja + 3);
    const hueco = (210 - firmas.length * anchoCaja) / (firmas.length + 1);
    firmas.forEach((f, i) => {
      const x = hueco + i * (anchoCaja + hueco);
      doc.setLineWidth(0.2);
      doc.rect(x, y, anchoCaja, altoRotulo);
      doc.setFont('helvetica', 'bold').setFontSize(8);
      doc.text(f.rol, x + anchoCaja / 2, y + 4.8, { align: 'center' });
      doc.setFont('helvetica', 'normal').text(f.cargo, x + anchoCaja / 2, y + 9.3, { align: 'center' });
      doc.rect(x, y + altoRotulo, anchoCaja, altoCaja);
    });
  }

  // ── Utilidades ───────────────────────────────────────────────

  /** Salta de página si lo que viene no cabe. Devuelve la nueva posición vertical. */
  private salto(doc: jsPDF, y: number, necesario: number): number {
    if (y + necesario <= LIMITE_PAGINA) return y;
    doc.addPage();
    this.marcaDeAguaSync(doc);
    return 20;
  }

  /** La marca de agua ya está en memoria desde el primer renderizado: se puede dibujar sin esperar. */
  private marcaDeAguaSync(doc: jsPDF): void {
    const dataUrl = this.imagenes.get('marca');
    if (!dataUrl) return;
    const lado = 80;
    const d = doc as any;
    d.saveGraphicsState();
    d.setGState(new d.GState({ opacity: 0.07 }));
    doc.addImage(dataUrl, IMAGENES.marca.formato, (210 - lado) / 2, (297 - lado) / 2, lado, lado);
    d.restoreGraphicsState();
  }

  private descripcion(a: ActivoParaActa): string {
    return a.descripcion?.trim() ? `${a.nombre} — ${a.descripcion.trim()}` : a.nombre;
  }

  private fechaCorta(v: string | Date, utc = false): string {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: utc ? 'UTC' : 'America/La_Paz' });
  }

  private fechaHora(d: Date): string {
    return d.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'America/La_Paz' });
  }

  private nombreArchivo(prefijo: string, sufijo: string): string {
    const limpio = String(sufijo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '-');
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
    return `${prefijo}-${limpio}-${hoy}.pdf`;
  }
}
