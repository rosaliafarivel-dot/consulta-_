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
  errorCarga = false;
  pendientes: FarmadocMovimiento[] = [];
  filtrados: FarmadocMovimiento[] = [];
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  procesando: number | null = null;
  confirmando = false;

  constructor(private farmadoc: FarmadocService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.farmadoc.listarPendientes().subscribe({
      next: pendientes => {
        this.pendientes = pendientes;
        this.aplicarFiltro();
        this.cargando = false;
      },
      error: e => {
        this.cargando = false;
        this.errorCarga = true;
        this.toast.error(FarmadocService.mensajeError(e));
      }
    });
  }

  cambiarFiltro(texto: string): void {
    this.filtro = texto;
    this.pagina = 1;
    this.aplicarFiltro();
  }

  get ocupado(): boolean {
    return this.cargando || this.confirmando || this.procesando !== null;
  }

  private aplicarFiltro(): void {
    const palabras = this.normalizar(this.filtro).split(/\s+/).filter(Boolean);
    this.filtrados = palabras.length ? this.pendientes.filter(m => {
      const texto = this.normalizar([
        m.fdm_sucursal_nombre, m.fdm_departamento_nombre, m.fdm_creado_por_nombre,
        periodo(m.fdm_mes, m.fdm_anio)
      ].join(' '));
      return palabras.every(palabra => texto.includes(palabra));
    }) : this.pendientes;
    this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtrados.length / this.porPagina)));
  }

  private normalizar(texto: string): string {
    return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  }

  validar(m: FarmadocMovimiento): void {
    if (this.ocupado) return;
    this.procesando = m.fdm_id;
    this.farmadoc.validar(m.fdm_id).subscribe({
      next: () => { this.procesando = null; this.toast.exito('Movimiento validado.'); this.recargar(); },
      error: e => { this.procesando = null; this.toast.error(FarmadocService.mensajeError(e)); this.recargar(); }
    });
  }

  async rechazar(m: FarmadocMovimiento): Promise<void> {
    if (this.ocupado) return;
    this.confirmando = true;
    let comentario: string;
    try {
      const alerta = await this.alertas.create({
        header: 'Devolver movimiento',
        subHeader: `${m.fdm_sucursal_nombre || 'Sucursal'} · ${periodo(m.fdm_mes, m.fdm_anio)}`,
        message: 'Indica el motivo. Volverá a estar editable para quien lo cargó.',
        inputs: [{ name: 'comentario', type: 'textarea', placeholder: 'Motivo de la devolución (obligatorio)' }],
        buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Devolver', role: 'confirm' }]
      });
      await alerta.present();
      const { role, data } = await alerta.onDidDismiss();
      if (role !== 'confirm') return;
      comentario = String(data?.values?.comentario ?? '').trim();
    } catch {
      this.toast.error('No se pudo abrir la devolución.');
      return;
    } finally {
      this.confirmando = false;
    }
    if (!comentario) { this.toast.advertencia('El motivo de la devolución es obligatorio.'); return; }
    this.procesando = m.fdm_id;
    this.farmadoc.rechazar(m.fdm_id, comentario).subscribe({
      next: () => { this.procesando = null; this.toast.exito('Movimiento devuelto.'); this.recargar(); },
      error: e => { this.procesando = null; this.toast.error(FarmadocService.mensajeError(e)); this.recargar(); }
    });
  }
}
