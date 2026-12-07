import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import qrcode from 'qrcode-generator';
import { anchoEnModulos, caracteresInvalidos, codificarCode39 } from '../utils/code39';
import { ActivoAsignacion, ActivoCustodio, ActivoFijo, ActivoSalida, CALIDAD_ACTIVO_UI, ESTADO_ACTIVO_UI, MOTIVO_SALIDA_UI } from '../../core/models/activo.model';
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
  zona?: string | null;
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
  'Informar a la Unidad de Activos Fijos quién es responsable de los bienes y en qué dependencia de la Caja de Salud de Caminos están ubicados.';

const FINALIDAD_SALIDA =
  'Dejar constancia de la salida temporal de un bien. El custodio mantiene la responsabilidad hasta el retorno del bien.';

const GLOSA = [
  'Utilizará con RESPONSABILIDAD los Equipos Portátiles (Notebook, Proyectores Multimedia, otros), ya que en caso de pérdida, tendrá que restituir dicho bien.',
  'Será responsable del uso y resguardo de todos los bienes detallados y asignados en su Acta Personal.',
  'Cuidará que estos Bienes estén destinados exclusivamente para fines institucionales.',
  'Adoptará todas las medidas posibles para que estos Bienes no estén expuestos a situaciones de deterioro, daño, robo o hurto.',
  'Velará por que estos Bienes no sean sometidos a usos inadecuados o negligentes que deriven en su pérdida o destrucción, ya que, inmediatamente, tendrá que restituir a la C.S.C. el valor total de los bienes afectados.',
  'Solicitará, oportunamente, el mantenimiento preventivo de estos Bienes cada vez que fuera necesario (vehículos o maquinarias especializadas).',
  'Asimismo, antes de reasignar o cambiar de ubicación física estos Bienes, solicitará autorización a la Unidad de Activos Fijos, mediante los formularios explicados de esta Unidad.'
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
 * basados en los formularios de SIACFI:
 * encabezado con logos, secciones numeradas, glosa de responsabilidad y cuadros de firma.
 */
@Injectable({ providedIn: 'root' })
export class PdfActivosService {
  private imagenes = new Map<string, string>();

  constructor(private toast: ToastService) {}

  // ── Formularios ──────────────────────────────────────────────

  /** ACTA DE ASIGNACIÓN: lo que recibe un custodio (uno o varios activos). */
  actaAsignacion(custodio: ActivoCustodio, activos: ActivoParaActa[], opciones: OpcionesActaAsignacion = {}): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      this.pintarAsignacion(doc, custodio, activos, opciones);
      this.entregar(doc, `reporte_asignacion_${activos[0]?.codigo ?? ''}.pdf`);
    });
  }

  /** ACTA DE DEVOLUCIÓN: el custodio anterior devuelve el bien (o varios) al encargado de Activos Fijos. */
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
    let y = this.encabezado(doc, 'ACTA DE ASIGNACIÓN', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fechaYMotivo(doc, y, opciones.fecha, 'MOTIVO DE LA ASIGNACIÓN DEL BIEN', opciones.tipo);
    y = this.seccion(doc, y, '1)  CUSTODIA DE LOS BIENES');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO:', custodio.nombreCompleto, 110],
      ['C.I. DEL CUSTODIO:', custodio.ci || '—', 60],
      ['UNIDAD/REGIONAL:', custodio.area || '—', 80]
    ]);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES');
    y = this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'CÓDIGO DEL ACTIVO', ancho: 20, alinear: 'center' },
      { titulo: 'DESCRIPCIÓN DEL BIEN', ancho: 60 },
      { titulo: 'NÚMERO DE SERIE', ancho: 35, alinear: 'center' },
      { titulo: 'CALIDAD', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 45, alinear: 'center' }
    ], activos.map((a, i) => [String(i + 1), a.codigo, this.descripcion(a), a.serie || '', a.calidad, opciones.observaciones || '']));
    y = this.observaciones(doc, y, null);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUÉ CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
      { rol: 'RECIBÍ CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
    ]);
  }

  private pintarDevolucion(doc: jsPDF, datos: DatosActaDevolucion): void {
    let y = this.encabezado(doc, 'ACTA DE DEVOLUCIÓN', 'FORM-01-CSC-UAF', FINALIDAD_CUSTODIA);
    y = this.fechaYMotivo(doc, y, datos.fecha, 'MOTIVO DE LA DEVOLUCIÓN DEL BIEN', datos.tipo);
    y = this.seccion(doc, y, '1)  CUSTODIA DE LOS BIENES');
    y = this.campos(doc, y, [
      ['NOMBRE DEL CUSTODIO ANTERIOR:', datos.custodioAnterior || '—', 80],
      ['NOMBRE DEL ENCARGADO DE ACTIVOS:', datos.encargado || '—', 60],
      ['UNIDAD/REGIONAL DEL CUSTODIO:', datos.area || '—', 60]
    ], 52);
    y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES');
    y = this.tabla(doc, y, [
      { titulo: 'N°', ancho: 10, alinear: 'center' },
      { titulo: 'CÓDIGO ACTIVO', ancho: 20, alinear: 'center' },
      { titulo: 'DESCRIPCIÓN', ancho: 40 },
      { titulo: 'MARCA', ancho: 22, alinear: 'center' },
      { titulo: 'MODELO', ancho: 23, alinear: 'center' },
      { titulo: 'SERIE', ancho: 25, alinear: 'center' },
      { titulo: 'CALIDAD', ancho: 20, alinear: 'center' },
      { titulo: 'OBSERVACIONES', ancho: 30, alinear: 'center' }
    ], datos.activos.map((a, i) => [String(i + 1), a.codigo, this.descripcion(a), a.marca || '', a.modelo || '', a.serie || '', a.calidad, datos.observaciones || '']));
    y = this.observaciones(doc, y, null);
    y = this.glosa(doc, y);
    this.firmas(doc, y, [
      { rol: 'ENTREGUÉ CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
      { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
      { rol: 'RECIBÍ CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
    ]);
  }

  /** ACTA DE BAJA DE ACTIVO. */
  actaBaja(activo: Pick<ActivoFijo, 'codigo' | 'nombre' | 'descripcion' | 'calidad' | 'categoria' | 'custodio' | 'fechaBaja' | 'fechaTransferencia' | 'motivoBaja'>): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'ACTA DE BAJA DE ACTIVO', 'FORM-01-CSC-UAF', 'Dejar constancia de la baja del bien y su motivo.');
      y = this.fecha(doc, 47.6, activo.fechaBaja);
      y = this.seccion(doc, y, '1)  CUSTODIA DE LOS BIENES');
      y = this.campos(doc, y, [
        ['NOMBRE DEL CUSTODIO:', activo.custodio?.nombreCompleto || 'No asignado', 60],
        ['UNIDAD/REGIONAL:', activo.custodio?.area || '—', 60]
      ], 40);
      y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES');
      // «Nombre» y «Descripción» se repiten cuando el activo no tiene descripción propia: se muestra una sola vez.
      const descripcion = activo.descripcion?.trim() && activo.descripcion.trim() !== activo.nombre.trim() ? activo.descripcion.trim() : '';
      y = this.tabla(doc, y, [
        { titulo: 'N°', ancho: 10, alinear: 'center' },
        { titulo: 'CÓDIGO DEL ACTIVO', ancho: 20, alinear: 'center' },
        { titulo: 'DESCRIPCIÓN DEL BIEN', ancho: 55 },
        { titulo: 'NOMBRE', ancho: 35, alinear: 'center' },
        { titulo: 'CALIDAD', ancho: 20, alinear: 'center' },
        { titulo: 'CATEGORÍA', ancho: 50, alinear: 'center' }
      ], [['1', activo.codigo, descripcion || activo.nombre, descripcion ? activo.nombre : '', activo.calidad, activo.categoria || 'No especificado']]);
      y = this.observaciones(doc, y, activo.motivoBaja || 'Sin motivo registrado', '3)  MOTIVO DE BAJA');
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
        ['ÁREA:', custodio?.area || '—', 80]
      ], 38);
      y = this.seccion(doc, y, '3)  DETALLE DEL BIEN');
      y = this.tabla(doc, y, [
        { titulo: 'CÓDIGO DEL ACTIVO', ancho: 30, alinear: 'center' },
        { titulo: 'DESCRIPCIÓN DEL BIEN', ancho: 85 },
        { titulo: 'NÚMERO DE SERIE', ancho: 35, alinear: 'center' },
        { titulo: 'ESTADO ANTERIOR', ancho: 40, alinear: 'center' }
      ], [[activo.codigo, this.descripcion(activo), activo.serie || '', salida.estadoAnterior || '']]);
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
      y = this.seccion(doc, y, '2)  DETALLE DE LOS BIENES');
      y = this.tabla(doc, y, [
        { titulo: 'CÓDIGO', ancho: 20, alinear: 'center' },
        { titulo: 'NOMBRE', ancho: 40 },
        { titulo: 'FECHA DE ASIGNACIÓN', ancho: 25, alinear: 'center' },
        { titulo: 'CALIDAD', ancho: 15, alinear: 'center' },
        { titulo: 'CATEGORÍA', ancho: 40 },
        { titulo: 'DESCRIPCIÓN', ancho: 50 }
      ], activos.map(a => [a.codigo, a.nombre, a.fechaAsignacion ? this.fechaCorta(a.fechaAsignacion) : '', a.calidad, a.categoria || '', a.descripcion || '']));
      y = this.observaciones(doc, y, null);
      y = this.glosa(doc, y);
      this.firmas(doc, y, [
        { rol: 'ENTREGUÉ CONFORME', cargo: 'RESPONSABLE DEL ACTIVO' },
        { rol: 'APRUEBO TRANSFERENCIA', cargo: 'UNIDAD DE ACTIVOS FIJOS' },
        { rol: 'RECIBÍ CONFORME', cargo: 'RESPONSABLE DEL CENTRO' }
      ]);
      this.entregar(doc, `informe_asignados_${custodio.apellido || custodio.nombre}.pdf`);
    });
  }

  /** Historial de custodia de un solo activo (el «reporte por parámetro» de SIACFI). */
  historialActivo(activo: { codigo: string; nombre: string; estado?: string }, asignaciones: ActivoAsignacion[]): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento();
      let y = this.encabezado(doc, 'HISTORIAL DE CUSTODIA', 'FORM-01-CSC-UAF', 'Detalle de todas las asignaciones y transferencias de custodio de un activo fijo.');
      y = this.fecha(doc, y, new Date(), true, 35);
      y = this.campos(doc, y, [
        ['CÓDIGO DEL ACTIVO:', activo.codigo, 60],
        ['NOMBRE DEL ACTIVO:', activo.nombre, 110]
      ], 38);
      y = this.seccion(doc, y, 'ASIGNACIONES');
      const orden = [...asignaciones].sort((a, b) => Date.parse(a.fechaAsignacion) - Date.parse(b.fechaAsignacion) || a.id - b.id);
      this.tabla(doc, y, [
        { titulo: 'N°', ancho: 10, alinear: 'center' },
        { titulo: 'EMPLEADO ASIGNADO', ancho: 45 },
        { titulo: 'EMPLEADO ANTERIOR', ancho: 40 },
        { titulo: 'OBSERVACIONES', ancho: 35 },
        { titulo: 'FECHA DE ASIGNACIÓN', ancho: 30, alinear: 'center' },
        { titulo: 'FECHA DE DEVOLUCIÓN', ancho: 30, alinear: 'center' }
      ], orden.map((a, i) => [
        String(i + 1), a.custodio?.nombreCompleto || `Custodio #${a.custodioId}`, a.custodioAnterior || '', a.observaciones || '',
        this.fechaCorta(a.fechaAsignacion), a.fechaDevolucion ? this.fechaCorta(a.fechaDevolucion) : activo.estado === 'BAJA' ? 'Hasta la baja' : 'Vigente'
      ]));
      this.entregar(doc, `historial_${activo.codigo}.pdf`);
    });
  }

  resumenPorGrupo(filas: { nombre: string; cantidad: number }[], titulo2 = 'Ordenado por grupo contable', custodio?: string): Promise<void> {
    return this.generar(async () => {
      const grupo = titulo2.replace(/^Ordenado por /, '');
      const titulo = `Resumen de activos por ${grupo}`;
      const total = filas.reduce((suma, fila) => suma + fila.cantidad, 0);
      const unidad = grupo === 'área del custodio' ? 'asignaciones vigentes' : 'activos vigentes';
      const doc = await this.nuevoDocumento('l');
      const y = this.encabezadoReporte(doc, titulo, [custodio, `${total} ${unidad}`].filter(Boolean).join(' · '));
      this.tabla(doc, y, [
        { titulo: grupo.toLocaleUpperCase('es'), ancho: 177 },
        { titulo: 'CANTIDAD', ancho: 50, alinear: 'center' },
        { titulo: 'PORCENTAJE', ancho: 50, alinear: 'center' }
      ], filas.map(fila => {
        const porcentaje = total ? fila.cantidad / total : 0;
        return [fila.nombre, String(fila.cantidad), porcentaje.toLocaleString('es-BO', { style: 'percent', maximumFractionDigits: 1 })];
      }));
      this.entregar(doc, `${titulo}.pdf`);
    });
  }

  informeInventario(activos: ActivoFijo[], filtros: string): Promise<void> {
    return this.generar(async () => {
      const doc = await this.nuevoDocumento('l');
      const y = this.encabezadoReporte(doc, 'Inventario de activos fijos', `${activos.length} bienes · ${filtros || 'Sin filtros'}`);
      this.tabla(doc, y, [
        { titulo: 'CÓDIGO', ancho: 28 },
        { titulo: 'BIEN / MARCA / MODELO', ancho: 56 },
        { titulo: 'SERIE', ancho: 32 },
        { titulo: 'CATEGORÍA', ancho: 39 },
        { titulo: 'ZONA', ancho: 34 },
        { titulo: 'CUSTODIO / ÁREA', ancho: 54 },
        { titulo: 'ESTADO / CALIDAD', ancho: 34 }
      ], activos.map(a => [
        a.codigo, [a.nombre, a.marca, a.modelo].filter(Boolean).join(' · '), a.serie || '-',
        a.categoria || '-', a.zona || '-',
        a.custodio ? [a.custodio.nombreCompleto, a.custodio.area].filter(Boolean).join('\n') : 'Sin custodio',
        [ESTADO_ACTIVO_UI[a.estado]?.texto ?? a.estado, CALIDAD_ACTIVO_UI[a.calidad]?.texto ?? a.calidad].join('\n')
      ]));
      this.entregar(doc, 'Inventario de activos fijos.pdf');
    });
  }

  private encabezadoReporte(doc: jsPDF, titulo: string, detalle: string): number {
    doc.addImage(this.imagenes.get('izquierdo')!, 'JPEG', 10, 9, 24, 24);
    doc.addImage(this.imagenes.get('derecho')!, 'PNG', 266, 9, 21, 24);
    doc.setTextColor(58, 81, 98).setFont('helvetica', 'bold').setFontSize(9);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.   /   ACTIVOS FIJOS', 40, 13);
    doc.setFont('helvetica', 'normal').text(this.fechaHora(new Date(), true), 260, 13, { align: 'right' });
    doc.setTextColor(27, 47, 63).setFont('helvetica', 'bold').setFontSize(16).text(titulo, 40, 22);
    doc.setFont('helvetica', 'normal').setFontSize(9);
    const lineas = doc.splitTextToSize(detalle, 220) as string[];
    doc.text(lineas, 40, 29);
    doc.setTextColor(0);
    return 36 + lineas.length * 4;
  }

  /** Etiqueta individual. La ficha conserva los campos originales de SIACFI. */
  etiquetaQr(activo: ActivoParaEtiqueta, soloCodigo = false): Promise<void> {
    return this.generar(async () => {
      await this.cargarImagen('izquierdo');
      const doc = new jsPDF({ format: [55, 80], orientation: 'landscape', compress: true, floatPrecision: 4 });
      this.pintarEtiqueta(doc, activo, 0, 0, soloCodigo);
      this.entregar(doc, 'Codigo de activo.pdf');
    });
  }

  /** Diez etiquetas recortables de 80 × 55 mm por hoja. El QR solo lleva el código estable del bien. */
  etiquetasQr(activos: ActivoParaEtiqueta[]): Promise<void> {
    return this.generar(async () => {
      if (!activos.length) return;
      await this.cargarImagen('izquierdo');
      const doc = new jsPDF({ format: 'a4', compress: true, floatPrecision: 4 });
      for (let i = 0; i < activos.length; i++) {
        if (i && i % 10 === 0) {
          doc.addPage();
          await new Promise(resolve => setTimeout(resolve, 0));
        }
        const x = 25 + (i % 2) * 80;
        const y = 11 + Math.floor((i % 10) / 2) * 55;
        doc.setDrawColor(180).setLineWidth(0.15).rect(x, y, 80, 55);
        this.pintarEtiqueta(doc, activos[i], x, y, true);
      }
      this.entregar(doc, 'Etiquetas de activos.pdf', false);
    });
  }

  private pintarEtiqueta(doc: jsPDF, activo: ActivoParaEtiqueta, x: number, y: number, soloCodigo: boolean): void {
    const fecha = (v?: string | null) => v ? this.fechaPhp(v, false, false) : '';
    const texto = soloCodigo ? activo.codigo : [
      `Asignado:  ${activo.custodio?.nombreCompleto || ''}`,
      `Calidad:  ${activo.calidad || ''}`,
      `Descripcion:  ${activo.descripcion?.slice(0, 80) || ''}`,
      `Area:  ${activo.custodio?.area || ''}`,
      `Nombre:  ${activo.nombre}`,
      `Categoria:  ${activo.categoria || ''}`,
      `Codigo:  ${activo.codigo}`,
      `Estado:  ${activo.estado || ''}`,
      `Fecha de adquisicion:  ${fecha(activo.fechaAlta)}`,
      `Fecha de transferencia:  ${fecha(activo.fechaTransferencia)}`
    ].join('\n\n');
    const qr = qrcode(0, soloCodigo ? 'M' : 'L');
    const anterior = qrcode.stringToBytes;
    qrcode.stringToBytes = (valor: string) => Array.from(new TextEncoder().encode(valor));
    try {
      qr.addData(texto);
      qr.make();
    } finally {
      qrcode.stringToBytes = anterior;
    }

    // Conservar cuatro módulos blancos por lado y unir las barras contiguas.
    const celdas = qr.getModuleCount();
    const paso = 39 / (celdas + 8);
    doc.setFillColor(0, 0, 0);
    for (let f = 0; f < celdas; f++) {
      for (let c = 0; c < celdas; c++) {
        if (!qr.isDark(f, c)) continue;
        const inicio = c;
        while (c + 1 < celdas && qr.isDark(f, c + 1)) c++;
        doc.rect(x + 39 + (inicio + 4) * paso, y + 2 + (f + 4) * paso, (c - inicio + 1) * paso, paso + .008, 'F');
      }
    }

    const centro = x + 21;
    doc.addImage(this.imagenes.get('izquierdo')!, 'JPEG', centro - 9, y + 3, 18, 18, 'institucion');
    doc.setTextColor(27, 47, 63).setFont('helvetica', 'bold').setFontSize(6);
    doc.text('UNIDAD DE ACTIVOS FIJOS', centro, y + 24, { align: 'center' });
    doc.setFontSize(8);
    this.rotulo(doc, activo.nombre, centro, y + 29, 35, 2);
    const ubicacion = soloCodigo ? activo.zona : activo.custodio?.area || activo.zona;
    if (ubicacion) {
      doc.setFont('helvetica', 'normal').setFontSize(6);
      this.rotulo(doc, ubicacion, centro, y + 36, 35, 2);
    }
    doc.setDrawColor(160, 171, 178).line(x + 4, y + 41, x + 76, y + 41);
    this.codigoEtiqueta(doc, activo.codigo, x + 40, y + 49, 72);
  }

  private rotulo(doc: jsPDF, texto: string, x: number, y: number, ancho: number, max: number): void {
    const lineas = doc.splitTextToSize(texto, ancho) as string[];
    if (lineas.length > max) lineas[max - 1] = lineas[max - 1].slice(0, -3) + '...';
    doc.text(lineas.slice(0, max), x, y, { align: 'center' });
  }

  private codigoEtiqueta(doc: jsPDF, codigo: string, x: number, y: number, ancho: number): void {
    doc.setFont('courier', 'bold').setFontSize(13);
    doc.setFontSize(13 * Math.min(1, ancho / doc.getTextWidth(codigo)));
    doc.text(codigo, x, y, { align: 'center' });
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
      this.codigoEtiqueta(doc, activo.codigo, 35, 27, 62);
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
  private entregar(doc: jsPDF, nombreArchivo: string, paginar = true): void {
    const hojas = doc.getNumberOfPages();
    if (paginar && hojas > 1) {
      const ancho = doc.internal.pageSize.getWidth();
      const y = doc.internal.pageSize.getHeight() - 8;
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(58, 81, 98);
      for (let hoja = 1; hoja <= hojas; hoja++) {
        doc.setPage(hoja);
        doc.text('Caja de Salud de Caminos y R.A.  /  Unidad de Activos Fijos', MARGEN, y);
        doc.text(`Página ${hoja} de ${hojas}`, ancho - MARGEN, y, { align: 'right' });
      }
    }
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
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: orientacion, compress: true });
    // Las tres imágenes se cargan una sola vez; el resto del dibujo es síncrono.
    await Promise.all((Object.keys(IMAGENES) as (keyof typeof IMAGENES)[]).map(k => this.cargarImagen(k)));
    this.marcaDeAguaSync(doc);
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
    const texto = valor ? this.fechaPhp(valor, conHora, false) : 'Sin fecha registrada';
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
    doc.setFont('helvetica', 'normal').setFontSize(9).setLineWidth(0.2).rect(MARGEN + 17, y, 35, 8);
    doc.text(texto, MARGEN + 18, y + 5.5);

    doc.setFont('helvetica', 'bold').setFontSize(8).setFillColor(220, 220, 220);
    doc.rect(95, y, 105, 8, 'FD');
    doc.text(titulo, 147.5, y + 5, { align: 'center' });
    y += 8;
    const marcaAsignacion = tipo === 'ASIGNACION';
    const marcaTransferencia = tipo === 'TRANSFERENCIA';
    const mantenimiento = tipo === 'MANTENIMIENTO';
    const casillas: [string, boolean, number][] = [
      ['ASIGNACIÓN', marcaAsignacion, 30],
      ['TRANSFERENCIA PRÉSTAMO', marcaTransferencia, 32],
      [mantenimiento ? 'MANTENIMIENTO' : 'ADQUISICIÓN NUEVA', mantenimiento || tipo === 'NUEVA_ADQUISICION', 28]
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
    return y + 8;
  }

  /** Pares «etiqueta: valor» con el valor dentro de un recuadro, como en el formulario. */
  private campos(doc: jsPDF, y: number, filas: [string, string, number][], anchoEtiqueta = 36): number {
    for (const [etiqueta, valor, ancho] of filas) {
      doc.setFont('helvetica', 'normal').setFontSize(7);
      const lineas = doc.splitTextToSize(valor || '—', ancho - 3) as string[];
      const alto = Math.max(6, 3 * lineas.length + 3);
      y = this.salto(doc, y, alto + 2);
      doc.text(etiqueta, MARGEN, y + 4.3);
      doc.setLineWidth(0.2).rect(MARGEN + anchoEtiqueta, y, ancho, alto);
      doc.text(lineas, MARGEN + anchoEtiqueta + 1.5, y + 4.2);
      y += alto + 1;
    }
    return y + 1;
  }

  private tabla(doc: jsPDF, y: number, columnas: Columna[], filas: string[][]): number {
    const informe = doc.internal.pageSize.getWidth() > 210.5;
    const limite = doc.internal.pageSize.getHeight() - 15;
    const alturaLinea = informe ? 3.8 : 3.2;
    const altoMinimo = informe ? 9 : 12;
    const cabecera = () => {
      doc.setFont('helvetica', 'bold').setFontSize(8);
      const lineas = columnas.map(c => doc.splitTextToSize(c.titulo, c.ancho - 2) as string[]);
      const alto = Math.max(8, Math.max(...lineas.map(l => l.length)) * 3.6 + 2);
      let x = MARGEN;
      doc.setLineWidth(0.2);
      if (informe) doc.setDrawColor(185, 198, 207);
      columnas.forEach((c, i) => {
        doc.setFillColor(231, 237, 241).rect(x, y, c.ancho, alto, 'FD');
        const bloque = lineas[i].length * 3.6;
        doc.text(lineas[i], x + c.ancho / 2, y + (alto - bloque) / 2 + 3, { align: 'center' });
        x += c.ancho;
      });
      y += alto;
      doc.setFont('helvetica', 'normal').setFontSize(informe ? 9 : 7);
    };
    const nuevaHoja = () => {
      doc.addPage();
      this.marcaDeAguaSync(doc);
      y = 16;
      cabecera();
    };
    cabecera();
    for (const fila of filas) {
      const lineas = fila.map((t, i) => doc.splitTextToSize(t ?? '', columnas[i].ancho - 3) as string[]);
      const longitud = Math.max(...lineas.map(l => l.length));
      // Mantener juntas las filas normales y repartir las descripciones muy extensas entre hojas.
      for (let inicio = 0; inicio < longitud;) {
        const restante = Math.max(altoMinimo, (longitud - inicio) * alturaLinea + 4);
        if (y + Math.min(restante, limite - 40) > limite) nuevaHoja();
        const cantidad = Math.min(longitud - inicio, Math.floor((limite - y - 4) / alturaLinea));
        const alto = Math.max(altoMinimo, cantidad * alturaLinea + 4);
        let x = MARGEN;
        columnas.forEach((c, i) => {
          doc.rect(x, y, c.ancho, alto);
          const texto = lineas[i].slice(inicio, inicio + cantidad);
          if (texto.length) {
            const yTexto = y + (alto - texto.length * alturaLinea) / 2 + alturaLinea * .8;
            if (c.alinear === 'center') doc.text(texto, x + c.ancho / 2, yTexto, { align: 'center' });
            else doc.text(texto, x + 1.5, yTexto);
          }
          x += c.ancho;
        });
        y += alto;
        inicio += cantidad;
      }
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
    return y + alto + 3;
  }

  private glosa(doc: jsPDF, y: number): number {
    y = this.salto(doc, y, 111);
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
    const altoRotulo = 13;
    const altoCaja = 30;
    y = this.salto(doc, y + 2, altoRotulo + altoCaja + 3);
    const posiciones = firmas.length === 3 ? [10, 75, 140] : firmas.length === 2 ? [27, 110] : [75];
    firmas.forEach((f, i) => {
      const x = posiciones[i];
      doc.setLineWidth(0.2);
      doc.rect(x, y, anchoCaja, altoRotulo);
      doc.setFont('helvetica', 'normal').setFontSize(7);
      doc.text(f.rol, x + anchoCaja / 2, y + 5, { align: 'center' });
      doc.text(f.cargo, x + anchoCaja / 2, y + 10, { align: 'center' });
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

  private descripcion(a: Pick<ActivoParaActa, 'nombre' | 'descripcion'>): string {
    const extra = a.descripcion?.trim();
    return extra && extra !== a.nombre.trim() ? `${a.nombre} — ${extra}` : a.nombre;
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
