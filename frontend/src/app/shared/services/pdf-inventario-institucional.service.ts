import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import {
  IinCierreDetalle, IinFilaInventario, IinGrupoResumen, IinIngresoDetalle, IinKardexFila, IinSalidaDetalle, IinTotalesCierre, IinTransferenciaDetalle, IinReembolso
} from '../../core/models/inventario-institucional.model';

interface Col { t: string; w: number; a?: 'l' | 'r' | 'c'; }
type Rgb = [number, number, number];
const AZUL: Rgb = [11, 61, 98];
const NARANJA: Rgb = [237, 91, 0];

const TIPOS_INGRESO: Record<string, string> = {
  compra_local: 'Compra local', transferencia: 'Transferencia', transferencia_regional: 'Transferencia regional', reembolso: 'Reembolso', donacion: 'Donación',
  devolucion: 'Devolución', otro: 'Otro', apertura: 'Apertura de inventario'
};

/**
 * Documentos del Inventario Institucional con jsPDF (ya incluido en el proyecto): notas de ingreso y salida
 * con el formato del sistema PHP original, inventario, kardex y cierre mensual. Todo se genera en el navegador.
 * Los «Excel» son CSV (UTF-8 con BOM y «;») que Excel abre directamente.
 */
@Injectable({ providedIn: 'root' })
export class PdfInventarioInstitucionalService {
  private logo?: Promise<string | null>;

  async notaReembolso(d: IinReembolso): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter' });
    let y = await this.cabecera(doc, 'LIQUIDACIÓN Y REEMBOLSO MENSUAL DE MEDICAMENTOS', 'N.º DE REEMBOLSO', d.numero);
    y = this.meta(doc, y, [['Fecha', this.fecha(d.fecha)], ['Almacén', d.almacen], ['Responsable', d.responsable], ['Facturas registradas', String(d.detalles.length)]]);
    y = this.parrafo(doc, y + 2, 'Compras externas de medicamentos realizadas por pacientes. Este comprobante es documental y no modifica las existencias físicas del almacén.');
    y = this.parrafo(doc, y + 3, 'RESUMEN CONSOLIDADO POR MEDICAMENTO · COSTO PROMEDIO PONDERADO', true);
    y = this.tabla(doc, y + 2, [
      { t: 'Código', w: 20 }, { t: 'Medicamento', w: 91 }, { t: 'Cant.', w: 20, a: 'r' }, { t: 'CPP (Bs)', w: 26, a: 'r' }, { t: 'Importe (Bs)', w: 27, a: 'r' }
    ], d.consolidados.map(x => [x.codigo, x.producto, this.n0(x.cantidad), this.n2(x.cpp), this.n2(x.importe)]), { tam: 8, total: ['TOTAL (Bs)', this.n2(d.total)] });
    y = this.parrafo(doc, y + 4, 'DETALLE POR PACIENTE / FACTURA', true);
    y = this.tabla(doc, y + 2, [
      { t: 'Paciente / factura', w: 48 }, { t: 'Medicamento', w: 68 }, { t: 'Cant.', w: 14, a: 'r' }, { t: 'P. unit. (Bs)', w: 25, a: 'r' }, { t: 'Subtotal (Bs)', w: 29, a: 'r' }
    ], d.detalles.map(x => [x.referencia, x.producto, this.n0(x.cantidad), this.n4(x.precio_unitario), this.n2(x.importe)]), { tam: 7.5, total: ['TOTAL (Bs)', this.n2(d.total)] });
    y = this.parrafo(doc, y + 4, `Total literal: ${d.total_literal}`, true);
    y = this.parrafo(doc, y + 2, `Observaciones: ${d.observacion || 'Sin observaciones.'}`);
    this.firmas(doc, y, [[`Responsable: ${d.responsable}`], ['Farmacia / Almacenes'], ['Auditoría / Contabilidad']]);
    this.pie(doc);
    doc.save(`${d.numero}.pdf`);
  }

  // ── Notas ────────────────────────────────────────────────────────────────
  async notaIngreso(d: IinIngresoDetalle): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter' });
    let y = await this.cabecera(doc, 'NOTA DE INGRESO A ALMACÉN', 'N.º DE NOTA DE INGRESO', d.numero_nota);
    y = this.meta(doc, y, [
      ['Fecha', this.fecha(d.fecha)], ['Almacén', d.almacen],
      ['Procedencia / proveedor', d.proveedor], ['Tipo de ingreso', TIPOS_INGRESO[d.tipo_ingreso] ?? d.tipo_ingreso],
      ['N.º remisión', d.numero_remision || '—'], ['N.º factura', d.numero_factura || '—'],
      ['N.º de orden de compra', d.numero_orden_compra || '—'], ['Registrado por', d.registrado_por || '—']
    ]);
    const cols: Col[] = [
      { t: 'Partida', w: 14 }, { t: 'LINAME', w: 15 }, { t: 'Descripción / concentración', w: 46 }, { t: 'Forma / unidad', w: 28 },
      { t: 'Lote', w: 20 }, { t: 'Vencim.', w: 19 }, { t: 'Cant.', w: 11, a: 'r' }, { t: 'P. unit. (Bs)', w: 17, a: 'r' }, { t: 'Importe (Bs)', w: 20, a: 'r' }
    ];
    y = this.tabla(doc, y, cols, d.items.map(i => [i.partida || '—', i.codigo, i.descripcion, `${i.forma || ''} / ${i.unidad}`, i.lote,
      i.vencimiento ? this.fecha(i.vencimiento) : 'No aplica', this.n0(i.cantidad), this.n4(i.precio_unitario), this.n2(i.importe)]),
      { tam: 7, total: ['TOTAL (Bs)', this.n2(d.total)] });
    y = this.parrafo(doc, y + 4, `Total literal: ${d.total_literal}`, true);
    y = this.parrafo(doc, y + 1, `Observaciones: ${d.observacion || 'Sin observaciones.'}`);
    this.firmas(doc, y, [[`Recibido por: ${d.recibido_por}`], [`Autorizado por: ${d.autorizado_por}`]]);
    this.pie(doc);
    doc.save(`nota-ingreso-${d.numero_nota.replace(/[^\dA-Za-z]+/g, '-')}.pdf`);
  }

  async notaSalida(d: IinSalidaDetalle): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter' });
    let y = await this.cabecera(doc, 'NOTA DE SALIDA DE ALMACÉN', 'N.º DE NOTA DE SALIDA', String(d.numero_salida));
    y = this.meta(doc, y, [
      ['Fecha', this.fecha(d.fecha)], ['Almacén', d.almacen], ['Destino', d.destino], ['Pedido / referencia', d.numero_pedido || '—'],
      ['Solicitado por', d.solicitado_por || '—'], ['Registrado por', d.registrado_por || '—']
    ]);
    const cols: Col[] = [
      { t: 'Partida', w: 15 }, { t: 'LINAME', w: 17 }, { t: 'Producto', w: 54 }, { t: 'Lote', w: 24 }, { t: 'Vencim.', w: 19 },
      { t: 'Cant.', w: 12, a: 'r' }, { t: 'P. unit. (Bs)', w: 18, a: 'r' }, { t: 'P. total (Bs)', w: 21, a: 'r' }
    ];
    y = this.tabla(doc, y, cols, d.items.map(i => [i.partida || '—', i.codigo, i.descripcion, i.lote, i.vencimiento ? this.fecha(i.vencimiento) : '—',
      this.n0(i.cantidad), this.n4(i.precio_unitario), this.n2(i.importe)]), { tam: 7, total: ['TOTAL (Bs)', this.n2(d.total)] });
    y = this.parrafo(doc, y + 4, `Total literal: ${d.total_literal}`, true);
    y = this.parrafo(doc, y + 1, `Observaciones: ${d.observaciones || 'Sin observaciones.'}`);
    if (d.estado === 'ANULADA') y = this.parrafo(doc, y + 1, 'NOTA ANULADA', true);
    this.firmas(doc, y, [[`Entregado por: ${d.registrado_por || '—'}`], [`Recibido por: ${d.entregado_a || '—'}`]]);
    this.pie(doc);
    doc.save(`nota-salida-${d.numero_salida}.pdf`);
  }

  async notaTransferencia(d: IinTransferenciaDetalle): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter' });
    let y = await this.cabecera(doc, 'NOTA DE TRANSFERENCIA ENTRE ALMACENES', 'N.º DE TRANSFERENCIA', String(d.numero));
    y = this.meta(doc, y, [['Fecha', this.fecha(d.fecha)], ['Registrado por', d.registrado_por || '—'], ['Almacén de origen', d.origen], ['Almacén de destino', d.destino]]);
    const cols: Col[] = [
      { t: 'Partida', w: 15 }, { t: 'LINAME', w: 17 }, { t: 'Producto', w: 54 }, { t: 'Lote', w: 24 }, { t: 'Vencim.', w: 19 },
      { t: 'Cant.', w: 12, a: 'r' }, { t: 'P. unit. (Bs)', w: 18, a: 'r' }, { t: 'P. total (Bs)', w: 21, a: 'r' }
    ];
    y = this.tabla(doc, y, cols, d.items.map(i => [i.partida || '—', i.codigo, i.descripcion, i.lote, i.vencimiento ? this.fecha(i.vencimiento) : '—',
      this.n0(i.cantidad), this.n4(i.precio_unitario), this.n2(i.importe)]), { tam: 7, total: ['TOTAL (Bs)', this.n2(d.total)] });
    y = this.parrafo(doc, y + 4, `Total literal: ${d.total_literal}`, true);
    y = this.parrafo(doc, y + 1, `Observaciones: ${d.observaciones || 'Sin observaciones.'}`);
    if (d.estado === 'ANULADA') y = this.parrafo(doc, y + 1, `TRANSFERENCIA ANULADA${d.motivo_anulacion ? `: ${d.motivo_anulacion}` : ''}`, true);
    this.firmas(doc, y, [[`Entrega (${d.origen})`], [`Recibe (${d.destino})`]]);
    this.pie(doc);
    doc.save(`nota-transferencia-${d.numero}.pdf`);
  }

  // ── Reportes ─────────────────────────────────────────────────────────────
  async inventario(filas: IinFilaInventario[], filtros: string): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' });
    const cols: Col[] = [
      { t: 'Partida', w: 16 }, { t: 'LINAME', w: 20 }, { t: 'Producto', w: 78 }, { t: 'Forma', w: 28 }, { t: 'Stock', w: 18, a: 'r' },
      { t: 'Mínimo', w: 16, a: 'r' }, { t: 'Próx. vencim.', w: 24 }, { t: 'Estado', w: 24 }, { t: 'Valor (Bs)', w: 28, a: 'r' }
    ];
    const reinicio = async (): Promise<number> => this.cabeceraSimple(doc, 'INVENTARIO DE ALMACÉN', filtros);
    const y = await reinicio();
    this.tabla(doc, y, cols, filas.map(f => [f.partida?.codigo || '—', f.codigo, f.nombre + (f.concentracion ? ` ${f.concentracion}` : ''),
      f.forma_farmaceutica || '', this.n0(f.stock_total), this.n0(f.stock_minimo), f.proximo_vencimiento ? this.fecha(f.proximo_vencimiento) : '—',
      this.estado(f), this.n2(f.valor_total)]), { tam: 7, total: ['VALOR TOTAL (Bs)', this.n2(filas.reduce((s, f) => s + f.valor_total, 0))] });
    this.pie(doc);
    doc.save(`inventario-${this.hoy()}.pdf`);
  }

  async kardex(filas: IinKardexFila[], filtros: string): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' });
    const cols: Col[] = [
      { t: 'Fecha', w: 18 }, { t: 'Tipo', w: 16 }, { t: 'Referencia', w: 20 }, { t: 'LINAME', w: 18 }, { t: 'Producto', w: 62 }, { t: 'Procedencia / destino', w: 46 },
      { t: 'Lote', w: 24 }, { t: 'Cant.', w: 13, a: 'r' }, { t: 'P. unit.', w: 16, a: 'r' }, { t: 'Total (Bs)', w: 21, a: 'r' }
    ];
    const y = await this.cabeceraSimple(doc, 'KARDEX DE MOVIMIENTOS', filtros);
    this.tabla(doc, y, cols, filas.map(f => [f.fecha ? this.fecha(f.fecha) : '—', f.tipo, f.referencia, f.codigo, f.producto, f.procedencia || '—', f.lote,
      this.n0(f.cantidad), this.n4(f.precio_unitario), this.n2(f.total)]), { tam: 7 });
    this.pie(doc);
    doc.save(`kardex-${this.hoy()}.pdf`);
  }

  /** Planilla del cierre mensual (A3 apaisado, como la del sistema PHP). Máx. 1000 ítems; para todo el catálogo usar CSV. */
  async cierre(periodo: string, almacen: string, detalles: IinCierreDetalle[], resumen: IinGrupoResumen[], totales: IinTotalesCierre): Promise<void> {
    const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' });
    let y = await this.cabeceraSimple(doc, `MOVIMIENTO MENSUAL FÍSICO VALORADO · ${periodo.slice(0, 7)}`, almacen);
    const g = (n: string): Col[] => [{ t: `${n} cant.`, w: 15, a: 'r' }, { t: 'P. unit.', w: 15, a: 'r' }, { t: 'Importe', w: 21, a: 'r' }];
    const cols: Col[] = [{ t: 'Partida', w: 13 }, { t: 'Código', w: 16 }, { t: 'Descripción', w: 54 }, { t: 'Forma', w: 16 },
      ...g('Saldo ant.'), ...g('Transf.'), ...g('Compra'), ...g('T. ingr.'), { t: 'Egr. cant.', w: 15, a: 'r' }, { t: 'Egr. imp.', w: 21, a: 'r' }, ...g('Saldo')];
    const fila = (d: IinCierreDetalle): string[] => [d.partida_codigo || '', d.codigo || '', d.descripcion, d.forma_farmaceutica || '',
      this.n0(d.saldo_anterior_cantidad), this.n2(d.saldo_anterior_precio), this.n2(d.saldo_anterior_importe),
      this.n0(d.transferencia_cantidad), this.n2(d.transferencia_precio), this.n2(d.transferencia_importe),
      this.n0(d.compra_local_cantidad), this.n2(d.compra_local_precio), this.n2(d.compra_local_importe),
      this.n0(d.total_ingresos_cantidad), this.n2(d.total_ingresos_precio), this.n2(d.total_ingresos_importe),
      this.n0(d.egreso_cantidad), this.n2(d.egreso_importe), this.n0(d.saldo_mes_cantidad), this.n2(d.saldo_mes_precio), this.n2(d.saldo_mes_importe)];
    y = this.tabla(doc, y, cols, detalles.map(fila), { tam: 6, total: ['SALDO DEL MES — ÍTEMS LISTADOS (Bs)', this.n2(detalles.reduce((t, d) => t + d.saldo_mes_importe, 0))] });
    // Resumen por grupos
    doc.addPage();
    y = await this.cabeceraSimple(doc, 'RESUMEN POR GRUPOS INSTITUCIONALES', `${almacen} · ${periodo.slice(0, 7)}`);
    const colsG: Col[] = [{ t: 'Grupo', w: 110 }, { t: 'Saldo anterior', w: 38, a: 'r' }, { t: 'Transf. / reembolsos', w: 38, a: 'r' }, { t: 'Compras locales', w: 38, a: 'r' },
      { t: 'Total ingresos', w: 38, a: 'r' }, { t: 'Egresos incl. reembolsos', w: 38, a: 'r' }, { t: 'Saldo del mes', w: 38, a: 'r' }];
    this.tabla(doc, y, colsG, resumen.map(r => [r.grupo, this.n2(r.saldo_anterior_importe), this.n2(r.transferencia_importe), this.n2(r.compra_local_importe),
      this.n2(r.total_ingresos_importe), this.n2(r.egreso_importe), this.n2(r.saldo_mes_importe)]), { tam: 8 });
    y = this.parrafo(doc, doc.internal.pageSize.getHeight() - 40, `Totales del cierre — saldo anterior: ${this.n2(totales.saldo_anterior_importe)} · ingresos: ${this.n2(totales.total_ingresos_importe)} · egresos: ${this.n2(totales.egreso_importe)} · saldo del mes: ${this.n2(totales.saldo_mes_importe)} (Bs)`, true);
    this.pie(doc);
    doc.save(`cierre-mensual-${periodo.slice(0, 7)}.pdf`);
  }

  // ── CSV («Excel») ────────────────────────────────────────────────────────
  csv(nombre: string, cabeceras: string[], filas: (string | number | null)[][]): void {
    const esc = (v: string | number | null): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const cuerpo = [cabeceras, ...filas].map(f => f.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${cuerpo}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${nombre}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ── Primitivas ───────────────────────────────────────────────────────────
  private cargarLogo(): Promise<string | null> {
    this.logo ??= fetch('assets/inventario-institucional/logo-caja.jpg').then(r => (r.ok ? r.blob() : Promise.reject()))
      .then(b => new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = no; fr.readAsDataURL(b); }))
      .catch(() => null);
    return this.logo;
  }

  private async cabecera(doc: jsPDF, titulo: string, etiqueta: string, numero: string): Promise<number> {
    const ancho = doc.internal.pageSize.getWidth();
    const logo = await this.cargarLogo();
    if (logo) { doc.addImage(logo, 'JPEG', 12, 8, 26, 12); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...AZUL);
    doc.text(titulo, ancho / 2 - 8, 15, { align: 'center' });
    const x = ancho - 12 - 52;
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.4); doc.rect(x, 8, 52, 15);
    doc.setFillColor(...AZUL); doc.rect(x, 8, 52, 6, 'F');
    doc.setFontSize(7); doc.setTextColor(255, 255, 255); doc.text(etiqueta, x + 26, 12.2, { align: 'center' });
    doc.setFontSize(12); doc.setTextColor(...NARANJA); doc.text(numero, x + 26, 20, { align: 'center' });
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.6); doc.line(12, 26, ancho - 12, 26);
    doc.setLineWidth(0.2);
    return 32;
  }

  private async cabeceraSimple(doc: jsPDF, titulo: string, sub: string): Promise<number> {
    const ancho = doc.internal.pageSize.getWidth();
    const logo = await this.cargarLogo();
    if (logo) { doc.addImage(logo, 'JPEG', 12, 7, 24, 11); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...AZUL);
    doc.text(titulo, ancho / 2, 13, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(90, 90, 90);
    doc.text(sub || 'Sin filtros', ancho / 2, 18, { align: 'center' });
    doc.text(`Emitido: ${new Date().toLocaleString('es-BO')}`, ancho - 12, 13, { align: 'right' });
    doc.setDrawColor(...AZUL); doc.setLineWidth(0.5); doc.line(12, 21, ancho - 12, 21); doc.setLineWidth(0.2);
    return 27;
  }

  private meta(doc: jsPDF, y: number, pares: [string, string][]): number {
    const ancho = doc.internal.pageSize.getWidth() - 24; const mitad = ancho / 2; const alto = 7;
    doc.setFontSize(8); doc.setDrawColor(191, 201, 210);
    pares.forEach(([k, v], i) => {
      const x = 12 + (i % 2) * mitad; const yy = y + Math.floor(i / 2) * alto;
      doc.rect(x, yy, mitad, alto);
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...AZUL); doc.text(`${k}:`, x + 2, yy + 4.6);
      const tk = doc.getTextWidth(`${k}: `) + 0.5;
      doc.setFont('helvetica', 'normal'); doc.setTextColor(34, 34, 34);
      doc.text(doc.splitTextToSize(String(v), mitad - tk - 4)[0] ?? '', x + 2 + tk, yy + 4.6);
    });
    return y + Math.ceil(pares.length / 2) * alto + 5;
  }

  /** Tabla con ajuste de texto, encabezado repetido por hoja y fila de total opcional. Devuelve la «y» final. */
  private tabla(doc: jsPDF, y: number, cols: Col[], filas: string[][], op: { tam: number; total?: string[] }): number {
    const alto = doc.internal.pageSize.getHeight(); const x0 = 12; const interlinea = op.tam * 0.43;
    const encabezado = (yy: number): number => {
      doc.setFillColor(...AZUL); doc.rect(x0, yy, cols.reduce((s, c) => s + c.w, 0), 6.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(op.tam); doc.setTextColor(255, 255, 255);
      let x = x0; for (const c of cols) { this.celda(doc, c.t, x, yy + 4.3, c, 1); x += c.w; }
      return yy + 6.5;
    };
    y = encabezado(y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(34, 34, 34); doc.setDrawColor(154, 167, 178);
    for (const fila of filas) {
      doc.setFontSize(op.tam);
      const lineas = fila.map((v, i) => doc.splitTextToSize(String(v ?? ''), cols[i].w - 2) as string[]);
      const h = Math.max(...lineas.map(l => l.length)) * interlinea + 2;
      if (y + h > alto - 18) { doc.addPage(); y = encabezado(14); doc.setFont('helvetica', 'normal'); doc.setTextColor(34, 34, 34); doc.setFontSize(op.tam); }
      let x = x0;
      lineas.forEach((l, i) => {
        doc.rect(x, y, cols[i].w, h);
        const tx = cols[i].a === 'r' ? x + cols[i].w - 1 : x + 1;
        doc.text(l, tx, y + interlinea + 0.6, { align: cols[i].a === 'r' ? 'right' : 'left' });
        x += cols[i].w;
      });
      y += h;
    }
    if (op.total) {
      doc.setFont('helvetica', 'bold');
      const w = cols.reduce((s, c) => s + c.w, 0); const wUlt = cols[cols.length - 1].w;
      doc.rect(x0, y, w, 6.5); doc.text(op.total[0], x0 + w - wUlt - 2, y + 4.4, { align: 'right' });
      if (op.total[1]) { doc.text(op.total[1], x0 + w - 1, y + 4.4, { align: 'right' }); }
      y += 6.5;
    }
    return y;
  }

  private celda(doc: jsPDF, t: string, x: number, y: number, c: Col, pad: number): void {
    doc.text(doc.splitTextToSize(t, c.w - 2)[0] ?? '', c.a === 'r' ? x + c.w - pad : x + pad, y, { align: c.a === 'r' ? 'right' : 'left' });
  }

  private parrafo(doc: jsPDF, y: number, t: string, negrita = false): number {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(8); doc.setTextColor(34, 34, 34);
    const l = doc.splitTextToSize(t, doc.internal.pageSize.getWidth() - 24);
    if (y > doc.internal.pageSize.getHeight() - 50) { doc.addPage(); y = 20; }
    doc.text(l, 12, y + 3);
    return y + 3 + l.length * 3.6;
  }

  private firmas(doc: jsPDF, y: number, firmantes: string[][]): void {
    const ancho = doc.internal.pageSize.getWidth(); const alto = doc.internal.pageSize.getHeight();
    if (y > alto - 55) { doc.addPage(); y = 20; }
    const yy = Math.max(y + 24, alto - 48); const hueco = (ancho - 24) / firmantes.length;
    doc.setFontSize(8); doc.setTextColor(34, 34, 34); doc.setDrawColor(51, 51, 51);
    firmantes.forEach(([t], i) => {
      const cx = 12 + hueco * i + hueco / 2;
      doc.line(cx - hueco * 0.3, yy, cx + hueco * 0.3, yy);
      doc.text(doc.splitTextToSize(t, hueco * 0.6), cx, yy + 4, { align: 'center' });
    });
  }

  private pie(doc: jsPDF): void {
    const total = doc.getNumberOfPages(); const w = doc.internal.pageSize.getWidth(); const h = doc.internal.pageSize.getHeight();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(102, 119, 136);
      doc.setDrawColor(...AZUL); doc.line(12, h - 13, w - 12, h - 13);
      doc.text('Documento generado por INTEGRA · Inventario Institucional · Caja de Salud de Caminos y R.A.', w / 2, h - 9, { align: 'center' });
      doc.text(`Página ${p} de ${total}`, w - 12, h - 9, { align: 'right' });
    }
  }

  private estado(f: IinFilaInventario): string {
    const s = f.estado_stock === 'SIN_STOCK' ? 'Sin stock' : f.estado_stock === 'STOCK_BAJO' ? 'Stock bajo' : 'Normal';
    return f.estado_vencimiento === 'VENCIDO' ? `${s} · vencido` : f.estado_vencimiento === 'PROXIMO' ? `${s} · por vencer` : s;
  }
  private fecha(iso: string): string { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; }
  private hoy(): string { return new Date().toISOString().slice(0, 10); }
  private n0(n: number): string { return (Number(n) || 0).toLocaleString('es-BO', { maximumFractionDigits: 3 }); }
  private n4(n: number): string { return (Number(n) || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
  private n2(n: number): string { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
}
