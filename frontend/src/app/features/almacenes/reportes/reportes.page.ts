import { Component, OnInit } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';

@Component({
  standalone: false,
  selector: 'app-almacenes-reportes',
  templateUrl: './reportes.page.html',
  styleUrls: ['./reportes.page.scss']
})
export class ReportesAlmacenesPage implements OnInit {
  cargando = true;
  reporte: any = null;

  generando = '';
  diasVencimiento = 90;
  readonly opcionesDias = [30, 60, 90, 180];

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private pdf: AlmacenPdfService
  ) {}

  /** Genera un reporte de stock/vencimientos pidiendo siempre datos frescos al servidor. */
  generar(tipo: 'stock-pdf' | 'stock-csv' | 'vencimientos-pdf' | 'vencimientos-csv'): void {
    this.generando = tipo;
    const fin = () => (this.generando = '');
    const error = () => { fin(); this.toastService.error('No se pudo generar el reporte'); };
    if (tipo.startsWith('stock')) {
      this.almacenService.listarStock().subscribe({
        next: lotes => {
          if (tipo === 'stock-csv') { this.pdf.csvLotes('stock-por-lote', lotes); fin(); return; }
          this.almacenService.resumenStock().subscribe({
            next: r => { this.pdf.reporteStock(lotes, r); fin(); },
            error: () => { this.pdf.reporteStock(lotes, null); fin(); }
          });
        },
        error
      });
      return;
    }
    this.almacenService.reporteVencimientos(this.diasVencimiento).subscribe({
      next: rep => {
        if (tipo === 'vencimientos-csv') this.pdf.csvLotes(`vencimientos-${rep.dias}-dias`, [...rep.vencidos, ...rep.por_vencer]);
        else this.pdf.reporteVencimientos(rep);
        fin();
      },
      error
    });
  }

  ngOnInit(): void {
    this.almacenService.obtenerReporte().subscribe(data => {
      this.reporte = data;
      this.cargando = false;
    });
  }
}
