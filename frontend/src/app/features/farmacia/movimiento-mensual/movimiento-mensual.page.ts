import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CargaMovimiento, FarmadocLinea } from '../../../core/models/farmadoc.model';
import { aniosDisponibles, ESTADO_MOV, OPCIONES_MES, periodo, r2 } from '../farmadoc.util';

/** Fila editable: los saldos se previsualizan aquí, pero el servidor los recalcula siempre. */
interface FilaEditable extends FarmadocLinea {
  ingresos: number | null;
  egresos: number | null;
}

@Component({
  standalone: false,
  selector: 'app-farmadoc-movimiento-mensual',
  templateUrl: './movimiento-mensual.page.html',
  styleUrls: ['./movimiento-mensual.page.scss']
})
export class MovimientoMensualPage implements OnInit {
  readonly meses = OPCIONES_MES;
  readonly anios = aniosDisponibles();
  readonly estados = ESTADO_MOV;

  cargando = true;
  guardando = false;
  carga: CargaMovimiento | null = null;
  filas: FilaEditable[] = [];

  mes = new Date().getMonth() + 1;
  anio = new Date().getFullYear();
  sucursalId: number | null = null;

  constructor(
    private farmadoc: FarmadocService,
    private toast: ToastService,
    private alertas: AlertController
  ) {}

  ngOnInit(): void { this.recargar(); }

  get periodoTexto(): string { return periodo(this.mes, this.anio); }
  get estadoActual() { return this.estados[this.carga?.movimiento?.fdm_estado ?? 'borrador']; }
  get puedeElegirSucursal(): boolean { return !!this.carga && this.carga.sucursales.length > 0; }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.obtenerCarga({ mes: this.mes, anio: this.anio, sucursalId: this.sucursalId }).subscribe({
      next: c => {
        this.carga = c;
        this.mes = c.mes;
        this.anio = c.anio;
        if (c.sucursal) this.sucursalId = c.sucursal.fds_id;
        this.filas = c.lineas.map(l => ({ ...l, ingresos: l.fdl_ingresos, egresos: l.fdl_egresos }));
        this.cargando = false;
      },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  // ── Vista previa del cálculo ─────────────────────────────────────
  private num(v: number | null): number { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  saldoActual(f: FilaEditable): number { return r2(f.fdl_saldo_anterior + this.num(f.ingresos) - this.num(f.egresos)); }
  valida(f: FilaEditable): boolean {
    return this.num(f.ingresos) >= 0 && this.num(f.egresos) >= 0 && this.saldoActual(f) >= 0;
  }
  bajoMinimo(f: FilaEditable): boolean { return this.saldoActual(f) < f.fdi_stock_minimo; }
  get hayErrores(): boolean { return this.filas.some(f => !this.valida(f)); }

  async enviar(): Promise<void> {
    const alerta = await this.alertas.create({
      header: 'Enviar movimiento',
      message: `Una vez enviado, ${this.periodoTexto} no podrá editarse hasta que sea validado o devuelto. ¿Enviar?`,
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Enviar', role: 'confirm' }]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role === 'confirm') this.guardar('enviar');
  }

  guardar(accion: 'guardar_borrador' | 'enviar'): void {
    if (!this.carga?.sucursal || this.hayErrores) return;
    this.guardando = true;
    this.farmadoc.guardarCarga({
      accion,
      sucursalId: this.carga.sucursal.fds_id,
      mes: this.mes,
      anio: this.anio,
      lineas: this.filas.map(f => ({ insumoId: f.fdl_insumo_id, ingresos: this.num(f.ingresos), egresos: this.num(f.egresos) }))
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toast.exito(accion === 'enviar' ? 'Movimiento enviado.' : 'Borrador guardado.');
        this.recargar();
      },
      error: e => { this.guardando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }
}
