import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FarmadocMovimiento } from '../../../core/models/farmadoc.model';
import { fechaCorta, periodo } from '../farmadoc.util';

@Component({
  standalone: false,
  selector: 'app-farmadoc-validar',
  templateUrl: './validar.page.html',
  styleUrls: ['./validar.page.scss']
})
export class ValidarPage implements OnInit {
  readonly fechaCorta = fechaCorta;
  readonly periodo = periodo;
  cargando = true;
  pendientes: FarmadocMovimiento[] = [];
  procesando: number | null = null;

  constructor(private farmadoc: FarmadocService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.listarPendientes().subscribe({
      next: p => { this.pendientes = p; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  validar(m: FarmadocMovimiento): void {
    this.procesando = m.fdm_id;
    this.farmadoc.validar(m.fdm_id).subscribe({
      next: () => { this.procesando = null; this.toast.exito('Movimiento validado.'); this.recargar(); },
      error: e => { this.procesando = null; this.toast.error(FarmadocService.mensajeError(e)); this.recargar(); }
    });
  }

  async rechazar(m: FarmadocMovimiento): Promise<void> {
    const alerta = await this.alertas.create({
      header: 'Devolver movimiento',
      subHeader: `${m.fdm_sucursal_nombre} · ${periodo(m.fdm_mes, m.fdm_anio)}`,
      message: 'Indica el motivo. Volverá a estar editable para quien lo cargó.',
      inputs: [{ name: 'comentario', type: 'textarea', placeholder: 'Motivo de la devolución (obligatorio)' }],
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Devolver', role: 'confirm' }]
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss();
    if (role !== 'confirm') return;
    const comentario = String(data?.values?.comentario ?? '').trim();
    if (!comentario) { this.toast.advertencia('El comentario de rechazo es obligatorio.'); return; }
    this.procesando = m.fdm_id;
    this.farmadoc.rechazar(m.fdm_id, comentario).subscribe({
      next: () => { this.procesando = null; this.toast.exito('Movimiento devuelto.'); this.recargar(); },
      error: e => { this.procesando = null; this.toast.error(FarmadocService.mensajeError(e)); this.recargar(); }
    });
  }
}
