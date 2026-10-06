import { Component, OnInit } from '@angular/core';
import { EnfermeriaService } from '../enfermeria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../print-document';

@Component({ standalone: false, selector: 'app-produccion-enfermeria', templateUrl: './produccion.page.html', styleUrls: ['./produccion.page.scss'] })
export class ProduccionEnfermeriaPage implements OnInit {
  readonly servicios = [
    'Consultorio dental', 'Cirugía - Endoscopia', 'Cirugía', 'UTI', 'UCIN', 'UTIP',
    'Recuperación', 'Medicina interna', 'Ginecología - Obstetricia', 'Pediatría',
    'Hemodiálisis', 'Emergencia - ETI', 'Quirófano', 'Cardiología', 'Otorrino', 'Cirugía (internación)'
  ];
  fecha = this.fechaLocal();
  servicio = this.servicios[0];
  tipoAtencion = 'consulta';
  detalles: Array<{ concepto: string; cantidad: number | null }> = [{ concepto: '', cantidad: null }];
  registros: any[] = [];
  cargando = false;
  guardando = false;

  constructor(private api: EnfermeriaService, private toast: ToastService) {}
  ngOnInit(): void { this.cargar(); }
  private fechaLocal(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  cargar(): void {
    this.cargando = true;
    this.api.produccion(this.fecha).subscribe({ next: rows => { this.registros = rows; this.cargando = false; this.cargarRegistroSeleccionado(); }, error: () => { this.cargando = false; this.toast.error('No se pudo cargar la producción diaria'); } });
  }
  guardar(): void {
    const detalles = this.detalles.filter(x => x.concepto.trim());
    if (this.guardando || !detalles.length || detalles.some(x => x.cantidad == null || !Number.isInteger(Number(x.cantidad)) || x.cantidad < 0)) { this.toast.advertencia('Escribe cada tipo de atención y una cantidad entera igual o mayor que cero.'); return; }
    this.guardando = true;
    const filas = detalles.map(x => ({ concepto: x.concepto.trim(), cantidad: Number(x.cantidad || 0) }));
    const total = filas.reduce((sum, row) => sum + row.cantidad, 0);
    this.api.guardarProduccion({ fecha: this.fecha, servicio: this.servicio, tipoAtencion: this.tipoAtencion, cantidad: total, detalles: filas }).subscribe({
      next: saved => { this.guardando = false; this.toast.exito('Producción guardada. Puedes continuar con otro servicio.'); this.registros = [...this.registros.filter(r => !(r.servicio === saved.servicio && r.tipoAtencion === saved.tipoAtencion)), saved]; },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message || 'No se pudo guardar la producción'); }
    });
  }
  agregarDetalle(): void { this.detalles.push({ concepto: '', cantidad: null }); }
  quitarDetalle(i: number): void { this.detalles.splice(i, 1); if (!this.detalles.length) this.agregarDetalle(); }
  seleccionCambio(): void { this.cargarRegistroSeleccionado(); }
  private cargarRegistroSeleccionado(): void {
    const row = this.registros.find(r => r.servicio === this.servicio && r.tipoAtencion === this.tipoAtencion);
    this.detalles = row?.detalles?.length ? row.detalles.map((d: any) => ({ concepto: d.concepto, cantidad: Number(d.cantidad) })) : [{ concepto: '', cantidad: null }];
  }
  get cantidadTotal(): number { return this.detalles.reduce((sum, row) => sum + Number(row.cantidad || 0), 0); }
  get estaEditando(): boolean { return this.registros.some(r => r.servicio === this.servicio && r.tipoAtencion === this.tipoAtencion); }
  fila(servicio: string): any { return this.registros.filter(r => r.servicio === servicio); }
  totalTipo(servicio: string, tipo: string): number { return this.fila(servicio).filter((r: any) => r.tipoAtencion === tipo).reduce((n: number, r: any) => n + r.cantidad, 0); }
  totalServicio(servicio: string): number { return this.totalTipo(servicio, 'consulta') + this.totalTipo(servicio, 'internacion'); }
  get totalConsultas(): number { return this.registros.filter(r => r.tipoAtencion === 'consulta').reduce((n, r) => n + r.cantidad, 0); }
  get totalInternacion(): number { return this.registros.filter(r => r.tipoAtencion === 'internacion').reduce((n, r) => n + r.cantidad, 0); }
  get totalDia(): number { return this.totalConsultas + this.totalInternacion; }
  detallesTexto(rows: any[]): string { return rows.reduce((parts: string[], r: any) => parts.concat((r.detalles || []).map((d: any) => `${d.concepto}: ${d.cantidad}`)), []).join(' · '); }
  imprimir(): void {
    const fecha = escaparImpresion(this.fecha.split('-').reverse().join('/'));
    const filas = this.servicios.map(servicio => {
      const rows = this.fila(servicio);
      const detalle = escaparImpresion(this.detallesTexto(rows) || '');
      const consulta = this.totalTipo(servicio, 'consulta');
      const internacion = this.totalTipo(servicio, 'internacion');
      const total = consulta + internacion;
      return `<tr><td class="left">${escaparImpresion(servicio)}</td><td>${consulta || ''}</td><td>${internacion || ''}</td><td><strong>${total || ''}</strong></td><td class="left">${detalle}</td></tr>`;
    }).join('');
    const cuerpo = `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>INFORME DIARIO DE PRODUCCIÓN<br>POR SERVICIOS DE ENFERMERÍA</h1><div class="brand">FECHA: ${fecha}</div></header><table class="grid report-grid"><thead><tr><th style="width:19%">SERVICIO</th><th style="width:12%">CONSULTA DIARIA</th><th style="width:12%">INTERNACIÓN</th><th style="width:9%">TOTAL</th><th>DETALLE / ACTIVIDAD REALIZADA</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><td class="left">TOTAL GENERAL</td><td>${this.totalConsultas || ''}</td><td>${this.totalInternacion || ''}</td><td>${this.totalDia || ''}</td><td>Informe consolidado de ${this.registros.length} registros</td></tr></tfoot></table><div class="signatures"><div><div class="signature"></div><div class="signature-label">RESPONSABLE DEL SERVICIO</div></div><div><div class="signature"></div><div class="signature-label">SUPERVISORA GENERAL · JEFATURA DE ENFERMERÍA</div></div></div></main>`;
    imprimirDocumento('Informe diario de producción de Enfermería', cuerpo, 'landscape');
  }
}
