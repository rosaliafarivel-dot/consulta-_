import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafCajaCompleta, CafCierreCaja, CafResumenCaja } from '../../../core/models/cafeteria.model';

/** Turno de caja: apertura, resumen en vivo, cierre con cuadre de efectivo e historial. */
@Component({
  standalone: false,
  selector: 'app-caja-caf',
  templateUrl: './caja.page.html',
  styleUrls: ['./caja.page.scss']
})
export class CajaCafPage implements OnInit {
  cargando = true;
  turno: CafCajaCompleta | null = null;
  resumen: CafResumenCaja | null = null;
  historial: CafCajaCompleta[] = [];

  montoApertura: number | null = 0;
  montoReal: number | null = null;
  observaciones = '';
  cierre: CafCierreCaja | null = null;
  guardando = false;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.cafService.historialCajas().subscribe({ next: h => this.historial = h, error: () => {} });
    this.cafService.turnoActivo().subscribe({
      next: t => {
        if (!t) { this.turno = null; this.resumen = null; this.cargando = false; return; }
        this.cafService.resumenTurno().subscribe({
          next: r => { this.turno = r.caja; this.resumen = r.resumen; this.cargando = false; },
          error: () => { this.cargando = false; this.toast.error('No se pudo cargar el resumen del turno'); }
        });
      },
      error: () => { this.cargando = false; this.toast.error('No se pudo consultar el turno de caja'); }
    });
  }

  /** Efectivo que debería haber en el cajón: apertura + ventas en efectivo. */
  get efectivoEsperado(): number {
    return Number(this.turno?.cja_monto_apertura ?? 0) + Number(this.resumen?.total_efectivo ?? 0);
  }

  get diferenciaPrevista(): number | null {
    return this.montoReal === null || this.montoReal === undefined ? null : Number(this.montoReal) - this.efectivoEsperado;
  }

  abrir(): void {
    const monto = Number(this.montoApertura ?? 0);
    if (isNaN(monto) || monto < 0) { this.toast.advertencia('Monto de apertura inválido'); return; }
    this.guardando = true;
    this.cafService.abrirCaja(monto).subscribe({
      next: () => { this.guardando = false; this.cierre = null; this.toast.exito('Turno de caja abierto'); this.recargar(); },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo abrir el turno'); }
    });
  }

  cerrar(): void {
    if (!this.turno) { return; }
    if (this.montoReal === null || this.montoReal === undefined || isNaN(Number(this.montoReal)) || Number(this.montoReal) < 0) {
      this.toast.advertencia('Ingresa el efectivo contado en el cajón'); return;
    }
    this.guardando = true;
    this.cafService.cerrarCaja(this.turno.cja_id, { montoCierreReal: Number(this.montoReal), observaciones: this.observaciones.trim() || undefined }).subscribe({
      next: c => {
        this.guardando = false; this.cierre = c; this.montoReal = null; this.observaciones = '';
        this.toast.exito('Turno cerrado'); this.recargar();
      },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cerrar el turno'); }
    });
  }

  tonoDiferencia(d: string | number | null): 'success' | 'warning' | 'danger' | 'neutral' {
    if (d === null || d === undefined) { return 'neutral'; }
    const n = Number(d);
    return n === 0 ? 'success' : n > 0 ? 'warning' : 'danger';
  }
}
