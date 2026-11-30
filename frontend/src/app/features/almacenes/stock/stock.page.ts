import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import { Almacen, EstadoLote, LoteAlmacen, ResumenStock } from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-stock-almacen',
  templateUrl: './stock.page.html',
  styleUrls: ['./stock.page.scss']
})
export class StockPage implements OnInit {
  cargando = true;
  almacenes: Almacen[] = [];
  lotes: LoteAlmacen[] = [];
  resumen: ResumenStock | null = null;

  filtroAlmacen: number | 'todos' = 'todos';
  filtroEstado: EstadoLote | 'todos' = 'todos';
  busqueda = '';

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private alertController: AlertController,
    private pdf: AlmacenPdfService
  ) {}

  ngOnInit(): void {
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.recargar();
  }

  recargar(): void {
    this.cargando = true;
    const almacenId = this.filtroAlmacen === 'todos' ? undefined : this.filtroAlmacen;
    this.almacenService.listarStock({ almacenId, q: this.busqueda.trim() || undefined }).subscribe({
      next: lotes => { this.lotes = lotes; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar el stock'); }
    });
    this.almacenService.resumenStock(almacenId).subscribe({ next: r => (this.resumen = r), error: () => (this.resumen = null) });
  }

  get filas(): LoteAlmacen[] {
    return this.lotes.filter(l => this.filtroEstado === 'todos' || l.estado === this.filtroEstado);
  }

  exportarCsv(): void { this.pdf.csvLotes('stock-por-lote', this.filas); }
  reportePdf(): void { this.pdf.reporteStock(this.filas, this.resumen); }
  etiquetas(): void { if (this.filas.length) this.pdf.etiquetasLotes(this.filas); }
  etiquetaDe(l: LoteAlmacen): void { this.pdf.etiquetasLotes([l]); }

  etiquetaEstado(l: LoteAlmacen): string {
    if (l.estado === 'vencido') return `Vencido hace ${Math.abs(l.dias_para_vencer)} d`;
    if (l.estado === 'por_vencer') return `Vence en ${l.dias_para_vencer} d`;
    return 'Vigente';
  }

  tonoEstado(l: LoteAlmacen): 'success' | 'warning' | 'danger' {
    return l.estado === 'vencido' ? 'danger' : l.estado === 'por_vencer' ? 'warning' : 'success';
  }

  async ajustar(lote: LoteAlmacen): Promise<void> {
    const alerta = await this.alertController.create({
      header: `Ajustar lote ${lote.lta_lote}`,
      subHeader: `${lote.medicamento} · existencia actual ${lote.lta_existencia}`,
      inputs: [
        { name: 'delta', type: 'number', placeholder: 'Cantidad (+ suma, − resta)' },
        { name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Aplicar',
          handler: (v: { delta: string; motivo: string }) => {
            const delta = Number(v.delta);
            if (!Number.isInteger(delta) || delta === 0 || !v.motivo?.trim()) {
              this.toastService.advertencia('Indica una cantidad entera distinta de cero y el motivo');
              return false;
            }
            this.almacenService.ajustarLote({ lta_id: lote.lta_id, delta, motivo: v.motivo.trim() }).subscribe({
              next: () => { this.toastService.exito('Ajuste registrado en el kardex'); this.recargar(); },
              error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo aplicar el ajuste')
            });
            return true;
          }
        }
      ]
    });
    await alerta.present();
  }
}
