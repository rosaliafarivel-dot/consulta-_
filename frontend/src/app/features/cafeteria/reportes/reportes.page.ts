import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafReporteVentas } from '../../../core/models/cafeteria.model';

@Component({
  standalone: false,
  selector: 'app-reportes-caf',
  templateUrl: './reportes.page.html',
  styleUrls: ['./reportes.page.scss']
})
export class ReportesCafPage implements OnInit {
  cargando = false;
  desde = '';
  hasta = '';
  reporte: CafReporteVentas | null = null;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void { this.rangoRapido(7); }

  private dia(d: Date): string { return d.toLocaleDateString('en-CA'); }

  /** Últimos N días, contando hoy. */
  rangoRapido(dias: number): void {
    const hoy = new Date();
    const ini = new Date();
    ini.setDate(hoy.getDate() - (dias - 1));
    this.desde = this.dia(ini);
    this.hasta = this.dia(hoy);
    this.consultar();
  }

  consultar(): void {
    if (!this.desde || !this.hasta) { this.toast.advertencia('Indica el rango de fechas'); return; }
    if (this.hasta < this.desde) { this.toast.advertencia('«Hasta» no puede ser anterior a «Desde»'); return; }
    this.cargando = true;
    this.cafService.reporteVentas(this.desde, this.hasta).subscribe({
      next: r => { this.reporte = r; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo generar el reporte'); }
    });
  }

  /** Ancho de barra (0–100) de un monto respecto al máximo de la lista. */
  porcentaje(valor: string, lista: { total: string }[]): number {
    const max = Math.max(...lista.map(x => Number(x.total)), 0);
    return max > 0 ? Math.round((Number(valor) / max) * 100) : 0;
  }

  etiquetaMetodo(m: string): string {
    return ({ efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as Record<string, string>)[m] ?? m;
  }
}
