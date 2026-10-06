import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import qrcode from 'qrcode-generator';
import { anchoEnModulos, caracteresInvalidos, codificarCode39 } from '../utils/code39';
import { ActivoAsignacion, ActivoCustodio, ActivoFijo, ActivoSalida, MOTIVO_SALIDA_UI } from '../../core/models/activo.model';
import { ToastService } from './toast.service';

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

/** Datos que lleva la etiqueta QR (los mismos que imprimía codigoactivo.php de SIACFI). */
export interface ActivoParaEtiqueta {
  codigo: string;
  nombre: string;
  calidad?: string | null;
  descripcion?: string | null;
  categoria?: string | null;
  estado?: string | null;
  fechaAlta?: string | null;
  fechaTransferencia?: string | null;
  custodio?: { nombreCompleto: string; area?: string | null } | null;
}

export interface OpcionesActaAsignacion { tipo?: string | null; fecha?: string | Date | null; observaciones?: string | null }

/** Un acta de devolución agrupa los activos que entrega un mismo custodio anterior. */
export interface DatosActaDevolucion {
  activos: ActivoParaActa[];
  custodioAnterior: string | null;
  encargado: string | null;
  /** Unidad/regional del custodio que devuelve. */
  area: string | null;
  tipo?: string | null;
  fecha?: string | Date | null;
  observaciones?: string | null;
}

const FINALIDAD_CUSTODIA =
  'Para informar a la Unidad de Activos Fijos quien sera el funcionario Responsable de los bienes detallados y cual sera su ' +
  'ubicacion fisica dentro de la CSC(Dependencia Especifica) y cual sera su Ubicacion Fisica dentro de la CSC(Dependencia Especifica).';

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
/** Opacidad de la marca de agua: en SIACFI tapaba el texto; aquí queda de fondo. */
const OPACIDAD_MARCA = 0.07;

/**
 * Formularios oficiales de la Unidad de Activos Fijos (FORM-01-CSC-UAF y FORM-02-CSC-UAF),
 * reproducidos de SIACFI con el mismo contenido, las mismas medidas y los mismos nombres de archivo:
 * encabezado con logos, secciones numeradas, glosa de responsabilidad y cuadros de firma.
 */
@Injectable({ providedIn: 'root' })
export class PdfActivosService {
  private imagenes = new Map<string, string>();

  constructor(private toast: ToastService) {}

  // ── Formularios ──────────────────────────────────────────────

  /** ACTA DE ASIGNACION: lo que recibe un custodio (uno o varios activos). */
  actaAsignacion(custodio: ActivoCustodio, activos: ActivoParaActa[], opciones: OpcionesActaAsignacion = {}): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      this.pintarAsignacion(doc, custodio, activos, opciones);
      this.entregar(doc, `reporte_asignacion_${activos[0]?.codigo ?? ''}.pdf`);
    });
  }

  /** ACTA DE DEVOLUCION: el custodio anterior devuelve el bien (o varios) al encargado de Activos Fijos. */
  actaDevolucion(datos: DatosActaDevolucion): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      this.pintarDevolucion(doc, datos);
      this.entregar(doc, `reporte_devolucion_${datos.activos[0]?.codigo ?? ''}.pdf`);
    });
  }

  /**
   * Las actas de un movimiento en UN solo PDF: primero la de devolución de cada custodio anterior (a Activos
   * Fijos) y al final la de asignación al nuevo custodio. Un solo archivo = una sola ventana y una sola
   * impresión (el navegador bloquea abrir varias pestañas de una vez).
   */
  actasDeMovimiento(devoluciones: DatosActaDevolucion[], asignacion: { custodio: ActivoCustodio; activos: ActivoParaActa[]; opciones?: OpcionesActaAsignacion } | null, nombreArchivo = 'actas_movimiento.pdf'): Promise<void> {
    return this.generar(async () => {
      if (!devoluciones.length && !asignacion) return;
      const doc = await this.nuevoDocumento();
      let primera = true;
      const nuevaHoja = () => { if (!primera) { doc.addPage(); this.marcaDeAguaSync(doc); } primera = false; };
      for (const d of devoluciones) { nuevaHoja(); this.pintarDevolucion(doc, d); }
      if (asignacion) { nuevaHoja(); this.pintarAsignacion(doc, asignacion.custodio, asignacion.activos, asignacion.opciones ?? {}); }
      this.entregar(doc, nombreArchivo);
    });
  }

  private pintarAsignacion(doc: jsPDF, custodio: ActivoCustodio, activos: ActivoParaActa[], opciones: OpcionesActaAsignacion): void {
    let y = this.encabezado(doc, 'ACTA DE ASIGNACION', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fechaYMotivo(doc, y, opciones.fecha, 'MOTIVO DE LA ASIGNACION DEL BIEN', opciones.tipo);
    y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', custodio.nombreCompleto, 80],
      ['C.I. DEL CUSTODIO:', custodio.ci || '—', 60],
      ['UNIDAD/REGIONAL:', custodio.area || '—', 80]
    ]);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGOS');
    y = this.tabla(doc, y, [
      { titulo: 'N#', ancho: 10, alinear: 'center' },
      { titulo: 'CODIGO DEL ACTIVO', ancho: 20, alinear: 'center' },
      { titulo: 'DESCRIPCION DEL BIEN', ancho: 60 },
      { titulo: 'NUMERO DE SERIE', ancho: 35, alinear: 'center' },
      { titulo: 'ESTADO DEL BIEN', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 45, alinear: 'center' }
    ], activos.map((a, i) => [String(i + 1), a.codigo, this.descripcion(a), a.serie || '', a.calidad, opciones.observaciones || '']));
    y = this.observaciones(doc, y, null);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUE CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
      { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
    ]);
  }

  private pintarDevolucion(doc: jsPDF, datos: DatosActaDevolucion): void {
    let y = this.encabezado(doc, 'ACTA DE DEVOLUCION', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fechaYMotivo(doc, y, datos.fecha, 'MOTIVO DE LA DEVOLUCION DEL BIEN', datos.tipo);
    y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO ANTERIOR:', datos.custodioAnterior || '—', 80],
      ['NOMBRE DEL ENCARGADO DE ACTIVOS:', datos.encargado || '—', 60],
      ['UNIDAD/REGIONAL DEL CUSTODIO:', datos.area || '—', 60]
    ], 52);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGOS');
    y = this.tabla(doc, y, [
      { titulo: 'ID', ancho: 10, alinear: 'center' },
      { titulo: 'CODIGO ACTIVO', ancho: 20, alinear: 'center' },
      { titulo: 'DESCRIPCION', ancho: 40 },
      { titulo: 'MARCA', ancho: 25, alinear: 'center' },
      { titulo: 'MODELO', ancho: 25, alinear: 'center' },
      { titulo: 'SERIE', ancho: 25, alinear: 'center' },
      { titulo: 'ESTADO', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 25, alinear: 'center' }
    ], datos.activos.map((a, i) => [String(i + 1), a.codigo, this.descripcion(a), a.marca || '', a.modelo || '', a.serie || '', a.calidad, datos.observaciones || '']));
    y = this.observaciones(doc, y, null);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUE CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
      { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
    ]);
  }

  /** ACTA DE BAJA DE ACTIVO. */
  actaBaja(activo: Pick<ActivoFijo, 'codigo' | 'nombre' | 'descripcion' | 'calidad' | 'categoria' | 'custodio' | 'fechaBaja' | 'fechaTransferencia' | 'motivoBaja'>): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'ACTA DE BAJA DE ACTIVO', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
      y = this.fecha(doc, 47.6, activo.fechaBaja || activo.fechaTransferencia);
      y = this.seccion(doc, y, '1)  ASIGNACION DE CUSTODIO DE BIENES DE ACTIVOS FIJOS');
      y = this.campos(doc, y, [
        ['NOMBRE DEL CUSTODIO:', activo.custodio?.nombreCompleto || 'No asignado', 60],
        ['UNIDAD/REGIONAL:', activo.custodio?.area || '—', 60]
      ], 40);
      y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGOS');
      // «Nombre» y «Descripción» se repiten cuando el activo no tiene descripción propia: se muestra una sola vez.
      const descripcion = activo.descripcion?.trim() && activo.descripcion.trim() !== activo.nombre.trim() ? activo.descripcion.trim() : '';
      y = this.tabla(doc, y, [
        { titulo: 'N#', ancho: 10, alinear: 'center' },
        { titulo: 'CODIGO DEL ACTIVO', ancho: 20, alinear: 'center' },
        { titulo: 'DESCRIPCION DEL BIEN', ancho: 55 },
        { titulo: 'NOMBRE', ancho: 35, alinear: 'center' },
        { titulo: 'ESTADO DEL BIEN', ancho: 20, alinear: 'center' },
        { titulo: 'CATEGORIA', ancho: 50, alinear: 'center' }
      ], [['1', activo.codigo, descripcion || activo.nombre, descripcion ? activo.nombre : '', activo.calidad, activo.categoria || 'No especificado']]);
      y = this.observaciones(doc, y, activo.motivoBaja);
      y = this.glosa(doc, y);
      this.firmas(doc, y, [
        { rol: 'APRUEBO BAJA', cargo: 'RESPONSABLE DE ACTIVOS' },
        { rol: 'APRUEBO BAJA', cargo: 'ENCARGADO DE OFICINA NACIONAL' }
      ]);
      this.entregar(doc, 'Acta de Baja.pdf');
    });
  }

  /** COMPROBANTE DE SALIDA (FORM-02): constancia de salida temporal; el custodio no cambia. */
  comprobanteSalida(
    salida: Pick<ActivoSalida, 'motivo' | 'destino' | 'fechaSalida' | 'fechaRetornoEstimada' | 'estadoAnterior' | 'observaciones'>,
    activo: { codigo: string; nombre: string; serie?: string | null; descripcion?: string | null },
    custodio: ActivoCustodio | null
  ): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'COMPROBANTE DE SALIDA', 'FORM-02-CSC-UAF', FINALIDAD_SALIDA);
      y = this.fecha(doc, y, salida.fechaSalida, true, 60);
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
      this.entregar(doc, `comprobante_salida_${activo.codigo}_${this.marcaDeTiempo()}.pdf`);
    });
  }

  /** INFORME DE ACTIVOS ASIGNADOS: todo lo que un custodio tiene a su cargo. */
  informeAsignados(custodio: ActivoCustodio, activos: ActivoParaActa[]): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'INFORME DE ACTIVOS ASIGNADOS', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
      y = this.fecha(doc, y, new Date(), true, 35);
      y = this.seccion(doc, y, '1) CUSTODIO DE BIENES DE ACTIVOS FIJOS');
      y = this.campos(doc, y, [
        ['NOMBRE DEL CUSTODIO:', custodio.nombreCompleto, 80],
        ['UNIDAD/REGIONAL:', custodio.area || '—', 80]
      ]);
      y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES A CARGOS');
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
        { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
        { rol: 'RECIBI CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
      ]);
      this.entregar(doc, `informe_asignados_${custodio.apellido || custodio.nombre}.pdf`);
    });
  }

  /** Historial de custodia de un solo activo (el «reporte por parámetro» de SIACFI). */
  historialActivo(activo: { codigo: string; nombre: string }, asignaciones: ActivoAsignacion[]): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'HISTORIAL DE CUSTODIA', 'FORM-01-CSC-UAF', 'Detalle de todas las asignaciones y transferencias de custodio de un activo fijo.');
      y = this.fecha(doc, y, new Date(), true, 35);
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
      this.entregar(doc, `historial_${activo.codigo}.pdf`);
    });
  }

  /** Resumen de Activos Fijos por grupo contable (horizontal), con las medidas de reportedegrupos.php. */
  resumenPorGrupo(filas: { nombre: string; cantidad: number }[], titulo2 = 'Ordenado por grupo contable'): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento('l');
      await this.marcaDeAgua(doc);
      await this.logos(doc, { izquierdo: [235, 10, 30, 30], derecho: [20, 10, 26.2, 30] });
      doc.setFont('helvetica', 'bold').setFontSize(20);
      doc.text('Resumen de Activos Fijos por grupo', 142.5, 17, { align: 'center' });
      doc.text(titulo2, 142.5, 27, { align: 'center' });
      doc.setFont('helvetica', 'normal').setFontSize(7);
      doc.text(`Fecha y hora de impresion: ${this.fechaPhp(new Date(), true, false, true).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3-$2-$1')}`, 277, 45.5, { align: 'right' });

      let y = 50;
      const cabecera = () => {
        doc.setFont('helvetica', 'bold').setFontSize(12);
        doc.text('Grupo contable', MARGEN, y + 6.5);
        doc.text('Cantidad de activos', MARGEN + 80, y + 6.5);
        y += 10;
      };
      cabecera();
      let total = 0;
      for (const f of filas) {
        if (y > 190) { doc.addPage('a4', 'l'); await this.marcaDeAgua(doc); y = 20; cabecera(); }
        doc.setFont('helvetica', 'normal').setFontSize(8).text(f.nombre, MARGEN, y + 6.3);
        doc.setFont('helvetica', 'bold').text(String(f.cantidad), MARGEN + 80, y + 6.3);
        total += f.cantidad;
        y += 10;
      }
      if (y > 190) { doc.addPage('a4', 'l'); await this.marcaDeAgua(doc); y = 20; }
      doc.setFont('helvetica', 'bold').setFontSize(12);
      doc.text('Total de productos', MARGEN, y + 6.5);
      doc.text(String(total), MARGEN + 80, y + 6.5);
      this.entregar(doc, 'Resumen de activos por grupo.pdf');
    });
  }

  // ── Etiqueta QR ──────────────────────────────────────────────

  /**
   * Etiqueta de 80 × 55 mm igual a la de SIACFI (codigoactivo.php): logo a la izquierda, QR con los
   * datos del activo a la derecha, y debajo el área, el código y «CAJA DE SALUD DE CAMINOS Y R.A. /
   * REGIONAL LA-PAZ».
   */
  etiquetaQr(activo: ActivoParaEtiqueta): Promise<void> {
    return this.generar(async () => {
      await this.cargarImagen('izquierdo');
      const doc = new jsPDF({ unit: 'mm', format: [55, 80], orientation: 'landscape' });

      // Contenido del QR: los mismos rótulos y el mismo orden que SIACFI. Sin acentos para que
      // cualquier lector lo decodifique igual.
      const dato = (v?: string | null) => this.sinAcentos((v ?? '').toString().trim());
      const fecha = (v?: string | null) => (v ? this.fechaIso(v) : '');
      const area = dato(activo.custodio?.area);
      const qrTexto =
        `Asignado:  ${dato(activo.custodio?.nombreCompleto)}\n\n` +
        `Calidad:  ${dato(activo.calidad)}\n\n` +
        `Descripcion:  ${dato(activo.descripcion).slice(0, 80)}\n\n` +
        `Area:  ${area}\n\n` +
        `Nombre:  ${dato(activo.nombre)}\n\n` +
        `Categoria:  ${dato(activo.categoria)}\n\n` +
        `Codigo:  ${dato(activo.codigo)}\n\n` +
        `Estado:  ${dato(activo.estado)}\n\n` +
        `Fecha de adquisicion:  ${fecha(activo.fechaAlta)}\n\n` +
        `Fecha de transferencia:  ${fecha(activo.fechaTransferencia)}\n\n`;

      // Logo (izquierda) y recuadro gris del QR (derecha), como en SIACFI.
      doc.addImage(this.imagenes.get('izquierdo')!, IMAGENES.izquierdo.formato, 5.5, 5, 32, 30);
      doc.setFillColor(226, 225, 224).rect(42, 5, 35, 28, 'F');
      const qr = qrcode(0, 'L');
      qr.addData(qrTexto);
      qr.make();
      const celdas = qr.getModuleCount();
      const lado = 26;                 // el QR se dibuja cuadrado (más fácil de leer) dentro del recuadro
      const paso = lado / celdas;
      const x0 = 42 + (35 - lado) / 2;
      const y0 = 5 + (28 - lado) / 2;
      doc.setFillColor(0, 0, 0);
      for (let f = 0; f < celdas; f++) {
        for (let c = 0; c < celdas; c++) {
          if (qr.isDark(f, c)) doc.rect(x0 + c * paso, y0 + f * paso, paso + 0.02, paso + 0.02, 'F');
        }
      }

      // Texto inferior.
      doc.setTextColor(0, 0, 0).setFont('times', 'bold').setFontSize(6);
      const lineasArea = doc.splitTextToSize(`${area} - R. T. A. F. - 2010`, 33) as string[];
      lineasArea.forEach((l, i) => doc.text(l, 22, 38.2 + i * 3, { align: 'center' }));
      doc.setFont('courier', 'bold').setFontSize(10);
      doc.text(activo.codigo, 59, 39.2, { align: 'center' });
      doc.setFont('times', 'bold').setFontSize(6);
      doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', 59, 43.2, { align: 'center' });
      doc.setFontSize(10).setTextColor(0, 0, 128);
      doc.text('REGIONAL LA-PAZ', 59, 47.8, { align: 'center' });

      this.entregar(doc, 'Codigo de activo.pdf');
    });
  }

  /** Etiqueta con código de barras Code 39 (para lectores de barras). Devuelve false si el código no se puede representar. */
  etiquetaCodigoBarras(activo: Pick<ActivoFijo, 'codigo' | 'nombre'>): boolean {
    if (caracteresInvalidos(activo.codigo).length) return false;
    this.generar(() => {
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
      this.entregar(doc, `codigo-barras-${activo.codigo}.pdf`);
    });
    return true;
  }

  // ── Piezas comunes del formulario ────────────────────────────

  /**
   * Ejecuta la generación de un PDF y avisa si algo falla. Sin esto, un error al cargar un logo o al
   * dibujar el formulario terminaba en una promesa rechazada que nadie veía: se pulsaba el botón y
   * «no salía nada».
   */
  private async generar(trabajo: () => void | Promise<void>): Promise<void> {
    try {
      await trabajo();
    } catch (e: any) {
      console.error('[PdfActivos]', e);
      this.toast.error('No se pudo generar el PDF: ' + (e?.message || 'error desconocido'));
    }
  }

  /**
   * Muestra el PDF como SIACFI (Output 'I'): en una pestaña nueva, listo para imprimir. Si el
   * navegador bloquea la ventana emergente, descarga el archivo.
   */
  private entregar(doc: jsPDF, nombreArchivo: string): void {
    const url = URL.createObjectURL(doc.output('blob'));
    const ventana = window.open(url, '_blank');
    if (!ventana) {
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombreArchivo;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  }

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
    if (!respuesta.ok) throw new Error(`No se encontró la imagen ${IMAGENES[clave].url} (HTTP ${respuesta.status})`);
    const blob = await respuesta.blob();
    if (!blob.type.startsWith('image/')) throw new Error(`${IMAGENES[clave].url} no es una imagen (¿falta el archivo en assets?)`);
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
    await this.cargarImagen('marca');
    this.marcaDeAguaSync(doc);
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
    if (derecho) doc.addImage(derecho, IMAGENES.derecho.formato, 185, 10, 17.5, 20);

    doc.setFont('helvetica', 'bold').setFontSize(18).text(titulo, 105, 17, { align: 'center' });
    doc.setFontSize(9).text('Finalidad:', 60, 25.5, { align: 'right' });
    doc.setFont('helvetica', 'normal').setFontSize(7);
    doc.text(doc.splitTextToSize(finalidad, 118) as string[], 62, 25.5, { lineHeightFactor: 1.9 });

    doc.setFont('helvetica', 'bold').setFontSize(12).text(formulario, 200, 44, { align: 'right' });
    doc.setLineWidth(0.3).line(MARGEN, 45.5, 200, 45.5);
    doc.line(MARGEN, 46.5, 200, 46.5);
    return 52;
  }

  /**
   * FECHA: valor en formato AAAA-MM-DD (como imprimía SIACFI). Sin recuadro en el acta de baja; con
   * recuadro de `anchoCaja` mm en los demás formularios. Las fechas sin hora (columnas de fecha) se
   * leen en UTC para que no se corran un día.
   */
  private fecha(doc: jsPDF, y: number, valor?: string | Date | null, conHora = false, anchoCaja = 0): number {
    const texto = this.fechaPhp(valor ?? new Date(), conHora, !conHora && !!valor);
    doc.setFont('helvetica', 'bold').setFontSize(10).text('FECHA:', MARGEN, y + 5);
    doc.setFont('helvetica', 'normal');
    if (anchoCaja) {
      doc.setLineWidth(0.2).rect(MARGEN + 17, y, anchoCaja, 8);
      doc.text(texto, MARGEN + 19, y + 5.5);
      return y + 10;
    }
    doc.text(texto, MARGEN + 17, y + 5);
    return y + 11.5;
  }

  /**
   * Fila de FECHA (recuadro de 35 mm) y, a la derecha desde x = 95, el cuadro «MOTIVO DE …»: tres
   * casillas grises con su recuadro en blanco donde se marca la X (medidas de reporte_asignacion.php).
   */
  private fechaYMotivo(doc: jsPDF, y: number, valor: string | Date | null | undefined, titulo: string, tipo?: string | null): number {
    const texto = this.fechaPhp(valor ?? new Date(), true, false, true);
    doc.setFont('helvetica', 'bold').setFontSize(10).text('FECHA:', MARGEN, y + 5.5);
    doc.setFont('helvetica', 'normal').setLineWidth(0.2).rect(MARGEN + 17, y, 35, 8);
    doc.text(texto, MARGEN + 18, y + 5.5);

    doc.setFont('helvetica', 'bold').setFontSize(8).setFillColor(220, 220, 220);
    doc.rect(95, y, 105, 8, 'FD');
    doc.text(titulo, 147.5, y + 5, { align: 'center' });
    y += 8;
    const marcaAsignacion = tipo === 'ASIGNACION';
    const marcaTransferencia = tipo === 'TRANSFERENCIA';
    const marcaOtro = !!tipo && !marcaAsignacion && !marcaTransferencia;
    const casillas: [string, boolean, number][] = [
      ['ASIGNACION', marcaAsignacion, 30],
      ['TRANSFERENCIA PRESTAMO', marcaTransferencia, 32],
      ['ADQUISICION NUEVA', marcaOtro, 28]
    ];
    let x = 95;
    for (const [rotulo, marcada, ancho] of casillas) {
      doc.setFillColor(220, 220, 220).setFont('helvetica', 'bold').setFontSize(8);
      doc.rect(x, y, ancho, 8, 'FD');
      const lineas = rotulo.split(' ');
      if (lineas.length > 1) {
        doc.text(lineas[0], x + ancho / 2, y + 3.2, { align: 'center' });
        doc.text(lineas.slice(1).join(' '), x + ancho / 2, y + 6.8, { align: 'center' });
      } else {
        doc.text(rotulo, x + ancho / 2, y + 5, { align: 'center' });
      }
      x += ancho;
      doc.setFillColor(255, 255, 255).rect(x, y, 5, 8, 'FD');
      if (marcada) doc.text('X', x + 2.5, y + 5.3, { align: 'center' });
      x += 5;
    }
    doc.setFillColor(255, 255, 255);
    return y + 10;
  }

  private seccion(doc: jsPDF, y: number, texto: string): number {
    y = this.salto(doc, y, 20);
    doc.setFont('helvetica', 'bold').setFontSize(10).setFillColor(220, 220, 220);
    doc.setLineWidth(0.2).rect(MARGEN, y, ANCHO, 5.5, 'FD');
    doc.text(texto, MARGEN + 1.5, y + 4);
    doc.setFillColor(255, 255, 255);
    return y + 9;
  }

  /** Pares «etiqueta: valor» con el valor dentro de un recuadro, como en el formulario. */
  private campos(doc: jsPDF, y: number, filas: [string, string, number][], anchoEtiqueta = 36): number {
    for (const [etiqueta, valor, ancho] of filas) {
      y = this.salto(doc, y, 10);
      doc.setFont('helvetica', 'normal').setFontSize(7).text(etiqueta, MARGEN, y + 4.3);
      doc.setLineWidth(0.2).rect(MARGEN + anchoEtiqueta, y, ancho, 6);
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
      doc.setLineWidth(0.2);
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
      const alto = Math.max(12, Math.max(...lineas.map(l => l.length)) * 3.2 + 4);
      if (y + alto > LIMITE_PAGINA) {
        doc.addPage();
        this.marcaDeAguaSync(doc);
        y = 20;
        cabecera();
        doc.setFont('helvetica', 'normal').setFontSize(7);
      }
      let x = MARGEN;
      doc.setLineWidth(0.2);
      columnas.forEach((c, i) => {
        doc.rect(x, y, c.ancho, alto);
        const bloque = lineas[i].length * 3.2;
        const yTexto = y + (alto - bloque) / 2 + 2.6;
        if (c.alinear === 'center') doc.text(lineas[i], x + c.ancho / 2, yTexto, { align: 'center' });
        else doc.text(lineas[i], x + 1.5, yTexto);
        x += c.ancho;
      });
      y += alto;
    }
    return y + 4;
  }

  /** «3) OBSERVACIONES»: la barra gris siempre; el recuadro sólo si hay algo que escribir. */
  private observaciones(doc: jsPDF, y: number, texto?: string | null, titulo = '3)  OBSERVACIONES'): number {
    y = this.seccion(doc, y, titulo);
    if (!texto?.trim()) return y - 3;
    doc.setFont('helvetica', 'normal').setFontSize(8);
    const lineas = doc.splitTextToSize(texto.trim(), ANCHO - 4) as string[];
    const alto = Math.max(10, lineas.length * 4 + 4);
    y = this.salto(doc, y, alto);
    doc.setLineWidth(0.3).rect(MARGEN, y, ANCHO, alto);
    doc.text(lineas, MARGEN + 2, y + 5);
    return y + alto + 5;
  }

  private glosa(doc: jsPDF, y: number): number {
    y = this.salto(doc, y, 78);
    doc.setFont('helvetica', 'bold').setFontSize(10).setFillColor(220, 220, 220);
    doc.setLineWidth(0.2).rect(MARGEN, y, ANCHO, 5.5, 'FD');
    doc.text('GLOSA DE RESPONSABILIDAD', 105, y + 4, { align: 'center' });
    doc.setFillColor(255, 255, 255);
    y += 11;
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

  /** Cuadros de firma de 60 mm: 3 en x = 10 / 75 / 140; 2 en x = 27 / 110 (posiciones del PDF de SIACFI). */
  private firmas(doc: jsPDF, y: number, firmas: Firma[]): void {
    const anchoCaja = 60;
    const altoRotulo = 16;
    const altoCaja = 30;
    y = this.salto(doc, y + 2, altoRotulo + altoCaja + 3);
    const posiciones = firmas.length === 3 ? [10, 75, 140] : firmas.length === 2 ? [27, 110] : [75];
    firmas.forEach((f, i) => {
      const x = posiciones[i];
      doc.setLineWidth(0.2);
      doc.rect(x, y, anchoCaja, altoRotulo);
      doc.setFont('helvetica', 'normal').setFontSize(7);
      doc.text(f.rol, x + anchoCaja / 2, y + 6, { align: 'center' });
      doc.text(f.cargo, x + anchoCaja / 2, y + 12, { align: 'center' });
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

  /** La marca de agua ya está en memoria tras el primer renderizado: se dibuja sin esperar. */
  private marcaDeAguaSync(doc: jsPDF): void {
    const dataUrl = this.imagenes.get('marca');
    if (!dataUrl) return;
    const ancho = doc.internal.pageSize.getWidth();
    const alto = doc.internal.pageSize.getHeight();
    const lado = 80;
    const d = doc as any;
    d.saveGraphicsState();
    d.setGState(new d.GState({ opacity: OPACIDAD_MARCA }));
    doc.addImage(dataUrl, IMAGENES.marca.formato, (ancho - lado) / 2, (alto - lado) / 2, lado, lado);
    d.restoreGraphicsState();
  }

  private descripcion(a: ActivoParaActa): string {
    const extra = a.descripcion?.trim();
    return extra && extra !== a.nombre.trim() ? `${a.nombre} — ${extra}` : a.nombre;
  }

  private sinAcentos(t: string): string {
    return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  /** AAAA-MM-DD [HH:mm[:ss]] como los PDF de SIACFI. `utc` para columnas de fecha sin hora. */
  private fechaPhp(v: string | Date, conHora: boolean, utc: boolean, segundos = false): string {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: utc ? 'UTC' : 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(d).reduce<Record<string, string>>((a, x) => (a[x.type] = x.value, a), {});
    const dia = `${p['year']}-${p['month']}-${p['day']}`;
    if (!conHora) return dia;
    const hh = p['hour'] === '24' ? '00' : p['hour'];
    return `${dia} ${hh}:${p['minute']}${segundos ? ':' + p['second'] : ''}`;
  }

  private fechaIso(v: string | Date): string {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }

  private fechaCorta(v: string | Date, utc = false): string {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: utc ? 'UTC' : 'America/La_Paz' });
  }

  private fechaHora(d: Date, sinSegundos = false): string {
    return d.toLocaleString('es-BO', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
      ...(sinSegundos ? {} : { second: '2-digit' }), hour12: false, timeZone: 'America/La_Paz'
    });
  }

  /** AAAAMMDD_HHMMSS en hora de Bolivia, como el nombre de archivo de salida_pdf.php. */
  private marcaDeTiempo(): string {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(new Date()).reduce<Record<string, string>>((a, x) => (a[x.type] = x.value, a), {});
    return `${p['year']}${p['month']}${p['day']}_${p['hour']}${p['minute']}${p['second']}`;
  }
}
