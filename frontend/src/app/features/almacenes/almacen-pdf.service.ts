import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import qrcode from 'qrcode-generator';
import {
  Baja, InventarioFisico, LoteAlmacen, ReporteVencimientos, ResumenStock, Transferencia
} from '../../core/models/almacen.model';

interface Columna { titulo: string; ancho: number; alinear?: 'left' | 'right' | 'center'; caja?: boolean; }

/**
 * Documentos imprimibles de Almacenes (actas, reportes y etiquetas QR) con jsPDF, que ya usa el proyecto.
 * Equivale a export_pdf.php / export_excel.php / qr-generate.php del sistema PHP.
 * Todo se genera en el navegador: no hace falta ninguna dependencia nueva.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenPdfService {
  private readonly margen = 12;

  // ── Actas ───────────────────────────────────────────────────

  actaTransferencia(t: Transferencia): void {
    const doc = new jsPDF({ orientation: 'landscape' });
    let y = this.encabezado(doc, 'Acta de transferencia entre almacenes', t.trc_codigo);
    y = this.pares(doc, y, [
      ['Origen', t.origen ?? '—'], ['Destino', t.destino ?? '—'],
      ['Fecha', this.fechaHora(t.trc_fecha)], ['Estado', this.estadoTransferencia(t.trc_estado)],
      ['Creada por', t.trc_usuario || '—'], ['Observaciones', t.trc_observaciones || '—']
    ]);
    const columnas: Columna[] = [
      { titulo: 'Medicamento', ancho: 80 }, { titulo: 'Lote', ancho: 36 }, { titulo: 'Vence', ancho: 26 },
      { titulo: 'Despachado', ancho: 28, alinear: 'right' }, { titulo: 'Recibido', ancho: 26, alinear: 'right' },
      { titulo: 'Costo unit.', ancho: 26, alinear: 'right' }, { titulo: 'Subtotal', ancho: 28, alinear: 'right' }
    ];
    const enRecepcion = t.trc_estado === 'completada';
    const filas = t.detalles.map(d => [
      d.medicamento, d.lote ?? '—', d.vencimiento ?? '—', `${d.trt_cantidad}`,
      enRecepcion ? `${d.trt_cantidad_recibida}${d.faltante ? ` (faltan ${d.faltante})` : ''}` : '—',
      this.dinero(d.trt_costo_unitario), this.dinero(d.subtotal)
    ]);
    y = this.tabla(doc, y, columnas, filas, 'Acta de transferencia entre almacenes', t.trc_codigo);
    const total = t.detalles.reduce((s, d) => s + d.subtotal, 0);
    y = this.texto(doc, y + 2, `Total valorizado: ${this.dinero(total)}`, true);
    if (t.trc_estado === 'anulada') {
      y = this.texto(doc, y + 2, `ANULADA por ${t.trc_anulada_por || '—'}: ${t.trc_motivo_anulacion}`, true);
    }
    this.firmas(doc, y, [
      ['Entrega (almacén origen)', t.trc_despachada_por], ['Recibe (almacén destino)', t.trc_recibida_por]
    ]);
    this.guardar(doc, `acta-${t.trc_codigo}`);
  }

  actaBaja(b: Baja): void {
    const doc = new jsPDF({ orientation: 'landscape' });
    let y = this.encabezado(doc, 'Acta de baja de stock', b.baj_codigo);
    y = this.pares(doc, y, [
      ['Almacén', b.almacen ?? '—'], ['Motivo', b.motivo_label],
      ['Fecha', this.fechaHora(b.baj_fecha)], ['Registrada por', b.baj_usuario || '—'],
      ['Observaciones', b.baj_observaciones || '—'], ['Valor de la baja', this.dinero(b.valor)]
    ]);
    const columnas: Columna[] = [
      { titulo: 'Medicamento', ancho: 90 }, { titulo: 'Lote', ancho: 40 }, { titulo: 'Vence', ancho: 28 },
      { titulo: 'Cantidad', ancho: 26, alinear: 'right' }, { titulo: 'Costo unit.', ancho: 30, alinear: 'right' }, { titulo: 'Subtotal', ancho: 30, alinear: 'right' }
    ];
    const filas = b.detalles.map(d => [d.medicamento, d.lote, d.vencimiento, `${d.bjd_cantidad}`, this.dinero(d.bjd_costo_unitario), this.dinero(d.subtotal)]);
    y = this.tabla(doc, y, columnas, filas, 'Acta de baja de stock', b.baj_codigo);
    y = this.texto(doc, y + 2, `${b.unidades} unidades · valor total ${this.dinero(b.valor)}`, true);
    this.firmas(doc, y, [['Responsable de almacén', b.baj_usuario], ['Jefatura', ''], ['Testigo', '']]);
    this.guardar(doc, `acta-${b.baj_codigo}`);
  }

  /** Abierto = hoja de conteo para llevar al almacén (con columna «Contado» en blanco); cerrado = acta de resultados. */
  actaInventario(inv: InventarioFisico): void {
    const doc = new jsPDF({ orientation: 'landscape' });
    const abierto = inv.ifc_estado === 'abierto';
    const mensual = Boolean(inv.ifc_periodo_mes);
    const titulo = mensual
      ? (abierto ? 'Hoja de conteo de inventario mensual' : 'Corte mensual de inventario físico')
      : (abierto ? 'Hoja de conteo de inventario físico' : 'Acta de inventario físico');
    let y = this.encabezado(doc, titulo, inv.ifc_codigo);
    y = this.pares(doc, y, [
      ['Almacén', inv.almacen ?? '—'], ...(mensual ? [['Periodo', inv.ifc_periodo_mes!] as [string, string]] : []),
      ['Fecha', this.fechaHora(inv.ifc_fecha)], ...(inv.ifc_fecha_programada ? [['Conteo programado', inv.ifc_fecha_programada] as [string, string]] : []),
      ['Abierto por', inv.ifc_usuario || '—'], ['Estado', inv.ifc_estado],
      ['Cerrado por', inv.ifc_cerrado_por || '—'], ['Observaciones', inv.ifc_observaciones || '—']
    ]);
    const mostrarSistema = !(abierto && inv.ifc_ciego);
    const columnas: Columna[] = [
      { titulo: 'Medicamento', ancho: 78 }, { titulo: 'Lote', ancho: 30 }, { titulo: 'Vence', ancho: 24 }, { titulo: 'Rack', ancho: 20 },
      ...(mostrarSistema ? [{ titulo: 'Sistema', ancho: 20, alinear: 'right' as const }] : []),
      { titulo: 'Contado', ancho: 24, alinear: 'right', caja: abierto },
      ...(!abierto ? [{ titulo: 'Dif.', ancho: 16, alinear: 'right' as const }, { titulo: 'Valor dif.', ancho: 24, alinear: 'right' as const }] : []),
      ...(abierto ? [{ titulo: 'Observación', ancho: 52, caja: true }] : [])
    ];
    const filas = inv.detalles.map(d => [
      d.medicamento, d.lote, d.vencimiento, d.rack || '—',
      ...(mostrarSistema ? [`${d.ifd_existencia_sistema ?? ''}`] : []),
      abierto ? '' : (d.ifd_existencia_contada === null ? 'sin contar' : `${d.ifd_existencia_contada}`),
      ...(!abierto ? [d.diferencia === null ? '' : `${d.diferencia}`, d.valor_diferencia === null ? '' : this.dinero(d.valor_diferencia)] : []),
      ...(abierto ? [''] : [])
    ]);
    y = this.tabla(doc, y, columnas, filas, titulo, inv.ifc_codigo, abierto ? 9 : 7);
    if (!abierto) {
      const r = inv.resumen;
      y = this.texto(doc, y + 2, `Lotes con diferencia: ${r.con_diferencia ?? 0} · faltante ${r.faltante_unidades ?? 0} u. (${this.dinero(r.valor_faltante ?? 0)}) · sobrante ${r.sobrante_unidades ?? 0} u. (${this.dinero(r.valor_sobrante ?? 0)}) · sin contar ${r.sin_contar}`, true);
    }
    this.firmas(doc, y, [['Contó', ''], ['Supervisó', inv.ifc_cerrado_por], ['Jefatura', '']]);
    this.guardar(doc, `${abierto ? 'conteo' : mensual ? 'corte-mensual' : 'acta'}-${inv.ifc_codigo}`);
  }

  // ── Reportes ────────────────────────────────────────────────

  reporteStock(lotes: LoteAlmacen[], resumen: ResumenStock | null, titulo = 'Stock valorizado por lote'): void {
    const doc = new jsPDF({ orientation: 'landscape' });
    let y = this.encabezado(doc, titulo, this.fechaHora(new Date().toISOString()));
    if (resumen) {
      y = this.pares(doc, y, [
        ['Unidades', `${resumen.unidades}`], ['Valor del inventario', this.dinero(resumen.valor_total)],
        ['Lotes por vencer', `${resumen.lotes_por_vencer} (${this.dinero(resumen.valor_por_vencer)})`], ['Lotes vencidos', `${resumen.lotes_vencidos} (${this.dinero(resumen.valor_vencido)})`]
      ]);
    }
    y = this.tabla(doc, y, this.columnasLotes(), lotes.map(l => this.filaLote(l)), titulo, '');
    const valor = lotes.reduce((s, l) => s + l.valor, 0);
    this.texto(doc, y + 2, `${lotes.length} lote(s) · ${lotes.reduce((s, l) => s + l.lta_existencia, 0)} unidades · valor ${this.dinero(valor)}`, true);
    this.guardar(doc, 'stock-valorizado');
  }

  reporteVencimientos(rep: ReporteVencimientos): void {
    const doc = new jsPDF({ orientation: 'landscape' });
    const titulo = `Vencimientos (próximos ${rep.dias} días)`;
    let y = this.encabezado(doc, titulo, this.fechaHora(new Date().toISOString()));
    y = this.pares(doc, y, [['Lotes vencidos', `${rep.vencidos.length}`], ['Lotes por vencer', `${rep.por_vencer.length}`], ['Valor en riesgo', this.dinero(rep.valor_en_riesgo)]]);
    y = this.texto(doc, y + 2, 'Vencidos (no se pueden despachar)', true);
    y = this.tabla(doc, y, this.columnasLotes(), rep.vencidos.map(l => this.filaLote(l)), titulo, '');
    y = this.texto(doc, y + 4, 'Por vencer', true);
    this.tabla(doc, y, this.columnasLotes(), rep.por_vencer.map(l => this.filaLote(l)), titulo, '');
    this.guardar(doc, 'vencimientos');
  }

  /** Etiquetas con QR (contenido `LOTE:<id>`), 2 columnas × 5 filas por hoja A4. */
  etiquetasLotes(lotes: LoteAlmacen[]): void {
    const doc = new jsPDF();
    const anchoEt = 94, altoEt = 54, x0 = 8, y0 = 10;
    lotes.forEach((l, i) => {
      const pos = i % 10;
      if (i > 0 && pos === 0) doc.addPage();
      const x = x0 + (pos % 2) * (anchoEt + 4);
      const y = y0 + Math.floor(pos / 2) * (altoEt + 2);
      doc.setDrawColor(160, 160, 160);
      doc.rect(x, y, anchoEt, altoEt);
      this.qr(doc, `LOTE:${l.lta_id}`, x + 3, y + 4, 40);
      doc.setTextColor(20, 20, 20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(l.medicamento ?? '—', anchoEt - 50).slice(0, 3), x + 47, y + 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Lote: ${l.lta_lote}`, x + 47, y + 26);
      doc.text(`Vence: ${l.lta_fecha_vencimiento}`, x + 47, y + 32);
      doc.text(`Almacén: ${l.almacen ?? '—'}`, x + 47, y + 38);
      doc.text(`Rack: ${l.lta_ubicacion_rack || '—'}`, x + 47, y + 44);
      doc.setFontSize(7);
      doc.setTextColor(110, 110, 110);
      doc.text(`LOTE:${l.lta_id}`, x + 3, y + altoEt - 3);
    });
    this.guardar(doc, lotes.length === 1 ? `etiqueta-lote-${lotes[0].lta_id}` : 'etiquetas-lotes');
  }

  // ── CSV (abre en Excel: UTF-8 con BOM y «;») ────────────────

  descargarCsv(nombre: string, filas: (string | number | null | undefined)[][]): void {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeff' + filas.map(f => f.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${nombre}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  csvLotes(nombre: string, lotes: LoteAlmacen[]): void {
    this.descargarCsv(nombre, [
      ['Medicamento', 'Código', 'Almacén', 'Lote', 'Proveedor', 'Vencimiento', 'Estado', 'Existencia', 'Costo unitario', 'Valor', 'Rack'],
      ...lotes.map(l => [l.medicamento, l.medicamento_codigo, l.almacen, l.lta_lote, l.proveedor, l.lta_fecha_vencimiento, l.estado, l.lta_existencia, l.lta_costo_unitario, l.valor, l.lta_ubicacion_rack])
    ]);
  }

  // ── Piezas internas ─────────────────────────────────────────

  private columnasLotes(): Columna[] {
    return [
      { titulo: 'Medicamento', ancho: 66 }, { titulo: 'Almacén', ancho: 40 }, { titulo: 'Lote', ancho: 28 }, { titulo: 'Vence', ancho: 24 },
      { titulo: 'Estado', ancho: 24 }, { titulo: 'Exist.', ancho: 18, alinear: 'right' }, { titulo: 'Costo', ancho: 22, alinear: 'right' }, { titulo: 'Valor', ancho: 28, alinear: 'right' }
    ];
  }

  private filaLote(l: LoteAlmacen): string[] {
    const estado = l.estado === 'vencido' ? 'Vencido' : l.estado === 'por_vencer' ? `Vence ${l.dias_para_vencer} d` : 'Vigente';
    return [l.medicamento ?? '—', l.almacen ?? '—', l.lta_lote, l.lta_fecha_vencimiento, estado, `${l.lta_existencia}`, this.dinero(l.lta_costo_unitario), this.dinero(l.valor)];
  }

  private encabezado(doc: jsPDF, titulo: string, codigo: string): number {
    const ancho = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 98, 254);
    doc.text('INTEGRA', this.margen, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text('Sistema de Gestión en Salud · Almacenes', this.margen, 21);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(20, 20, 20);
    doc.text(titulo, ancho - this.margen, 15, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(codigo, ancho - this.margen, 21, { align: 'right' });
    doc.setDrawColor(200, 200, 200);
    doc.line(this.margen, 24, ancho - this.margen, 24);
    return 31;
  }

  /** Pares «etiqueta: valor» en dos columnas. */
  private pares(doc: jsPDF, y: number, datos: [string, string][]): number {
    const ancho = doc.internal.pageSize.getWidth();
    const mitad = (ancho - this.margen * 2) / 2;
    doc.setFontSize(9.5);
    datos.forEach(([k, v], i) => {
      const x = this.margen + (i % 2) * mitad;
      const yy = y + Math.floor(i / 2) * 6;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(60, 60, 60);
      doc.text(`${k}:`, x, yy);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(20, 20, 20);
      doc.text(doc.splitTextToSize(v, mitad - 34)[0] ?? '', x + 32, yy);
    });
    return y + Math.ceil(datos.length / 2) * 6 + 4;
  }

  private texto(doc: jsPDF, y: number, texto: string, negrita = false): number {
    const ancho = doc.internal.pageSize.getWidth();
    doc.setFont('helvetica', negrita ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(20, 20, 20);
    const lineas = doc.splitTextToSize(texto, ancho - this.margen * 2);
    doc.text(lineas, this.margen, y + 4);
    return y + 4 + lineas.length * 5;
  }

  /** Tabla con encabezado repetido en cada hoja. Devuelve la «y» donde terminó. */
  private tabla(doc: jsPDF, y: number, columnas: Columna[], filas: string[][], titulo: string, codigo: string, tamano = 8): number {
    const alto = tamano > 8 ? 8 : 6.2;
    const altoPagina = doc.internal.pageSize.getHeight();
    const dibujarEncabezado = (yy: number): number => {
      doc.setFillColor(238, 241, 246);
      doc.rect(this.margen, yy - 4.5, columnas.reduce((s, c) => s + c.ancho, 0), alto, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(tamano);
      doc.setTextColor(60, 60, 60);
      let x = this.margen;
      for (const c of columnas) { this.celda(doc, c.titulo, x, yy, c); x += c.ancho; }
      return yy + alto;
    };
    y = dibujarEncabezado(y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(20, 20, 20);
    for (const fila of filas) {
      if (y > altoPagina - 40) {
        doc.addPage();
        const yNueva = this.encabezado(doc, titulo, codigo);
        y = dibujarEncabezado(yNueva);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(20, 20, 20);
      }
      doc.setFontSize(tamano);
      let x = this.margen;
      fila.forEach((valor, i) => {
        this.celda(doc, valor, x, y, columnas[i]);
        if (columnas[i].caja) { doc.setDrawColor(120, 120, 120); doc.rect(x + 1, y - 4.4, columnas[i].ancho - 2, alto - 0.6); }
        x += columnas[i].ancho;
      });
      doc.setDrawColor(228, 228, 228);
      doc.line(this.margen, y + 1.8, x, y + 1.8);
      y += alto;
    }
    return y;
  }

  private celda(doc: jsPDF, texto: string, x: number, y: number, col: Columna): void {
    const util = col.ancho - 3;
    let t = texto ?? '';
    while (t.length > 1 && doc.getTextWidth(t) > util) t = t.slice(0, -1);
    if (t.length < (texto ?? '').length) t = `${t.slice(0, -1)}…`;
    if (col.alinear === 'right') doc.text(t, x + col.ancho - 1.5, y, { align: 'right' });
    else if (col.alinear === 'center') doc.text(t, x + col.ancho / 2, y, { align: 'center' });
    else doc.text(t, x + 1.5, y);
  }

  private firmas(doc: jsPDF, y: number, firmantes: [string, string][]): void {
    const ancho = doc.internal.pageSize.getWidth();
    const alto = doc.internal.pageSize.getHeight();
    if (y > alto - 40) { doc.addPage(); y = 30; }
    const yy = Math.max(y + 22, alto - 32);
    const hueco = (ancho - this.margen * 2) / firmantes.length;
    doc.setFontSize(9);
    firmantes.forEach(([rol, nombre], i) => {
      const x = this.margen + i * hueco + 8;
      doc.setDrawColor(90, 90, 90);
      doc.line(x, yy, x + hueco - 24, yy);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(20, 20, 20);
      if (nombre) doc.text(nombre, x + (hueco - 24) / 2, yy - 2, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(rol, x + (hueco - 24) / 2, yy + 5, { align: 'center' });
    });
  }

  /** Dibuja un código QR vectorial (cuadrados rellenos): nítido a cualquier tamaño y sin imágenes. */
  private qr(doc: jsPDF, contenido: string, x: number, y: number, lado: number): void {
    const q = qrcode(0, 'M');
    q.addData(contenido);
    q.make();
    const n = q.getModuleCount();
    const m = lado / n;
    doc.setFillColor(0, 0, 0);
    for (let f = 0; f < n; f++) {
      for (let c = 0; c < n; c++) {
        if (q.isDark(f, c)) doc.rect(x + c * m, y + f * m, m + 0.02, m + 0.02, 'F');
      }
    }
  }

  private guardar(doc: jsPDF, nombre: string): void {
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(130, 130, 130);
      doc.text(`Página ${p} de ${total}`, doc.internal.pageSize.getWidth() - this.margen, doc.internal.pageSize.getHeight() - 6, { align: 'right' });
    }
    doc.save(`${nombre}.pdf`);
  }

  private dinero(n: number): string { return (Math.round((n || 0) * 100) / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  private fechaHora(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  private estadoTransferencia(e: string): string {
    return ({ pendiente: 'Pendiente', en_transito: 'En tránsito', completada: 'Completada', anulada: 'Anulada' } as Record<string, string>)[e] ?? e;
  }
}
