import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Almacen, FilaReposicion, StockMinimo } from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-reposicion',
  templateUrl: './reposicion.page.html',
  styleUrls: ['./reposicion.page.scss']
})
export class ReposicionPage implements OnInit {
  cargando = true;
  pestana: 'reposicion' | 'minimos' = 'reposicion';
  almacenes: Almacen[] = [];
  medicamentos: { mdm_id: number; mdm_nombre_comercial: string }[] = [];
  filtroAlmacen: number | 'todos' = 'todos';

  filas: FilaReposicion[] = [];
  minimos: StockMinimo[] = [];

  form = { almacenId: null as number | null, medicamentoId: null as number | null, minimo: null as number | null, maximo: null as number | null };

  constructor(
    private almacenService: AlmacenService,
    private clinicoService: ClinicoService,
    private toastService: ToastService,
    private alertController: AlertController,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.clinicoService.listarMedicamentos().subscribe(m =>
      (this.medicamentos = m.map(x => ({ mdm_id: x.mdm_id, mdm_nombre_comercial: x.mdm_nombre_comercial }))));
    this.recargar();
  }

  private get almacenId(): number | undefined { return this.filtroAlmacen === 'todos' ? undefined : this.filtroAlmacen; }

  recargar(): void {
    this.cargando = true;
    this.almacenService.reposicion(this.almacenId).subscribe({
      next: f => { this.filas = f; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo calcular la reposición'); }
    });
    this.almacenService.listarMinimos(this.almacenId).subscribe(m => (this.minimos = m));
  }

  /** Abre «Nueva transferencia» con origen, destino y cantidad ya cargados. */
  crearTransferencia(f: FilaReposicion): void {
    if (!f.origen_sugerido) { this.toastService.advertencia('Ningún almacén central tiene stock de este medicamento'); return; }
    this.router.navigate(['/almacenes/transferencias'], {
      queryParams: { origen: f.origen_sugerido.id, destino: f.smn_almacen_id, medicamento: f.smn_medicamento_id, cantidad: f.cantidad_transferible }
    });
  }

  guardarMinimo(): void {
    const { almacenId, medicamentoId, minimo, maximo } = this.form;
    if (!almacenId || !medicamentoId || minimo === null || minimo < 0) {
      this.toastService.advertencia('Selecciona almacén, medicamento y un mínimo mayor o igual a cero');
      return;
    }
    if (maximo !== null && maximo !== undefined && `${maximo}` !== '' && maximo < minimo) {
      this.toastService.advertencia('El máximo no puede ser menor que el mínimo');
      return;
    }
    this.almacenService.guardarMinimo({
      smn_almacen_id: almacenId, smn_medicamento_id: medicamentoId, smn_minimo: minimo,
      smn_maximo: maximo === null || `${maximo}` === '' ? null : maximo
    }).subscribe({
      next: () => { this.toastService.exito('Mínimo guardado'); this.form = { almacenId, medicamentoId: null, minimo: null, maximo: null }; this.recargar(); },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el mínimo')
    });
  }

  editar(m: StockMinimo): void {
    this.form = { almacenId: m.smn_almacen_id, medicamentoId: m.smn_medicamento_id, minimo: m.smn_minimo, maximo: m.smn_maximo };
  }

  async eliminar(m: StockMinimo): Promise<void> {
    const alerta = await this.alertController.create({
      header: 'Quitar mínimo',
      message: `${m.medicamento} en ${m.almacen} dejará de generar alertas de reposición.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Quitar', role: 'destructive',
          handler: () => this.almacenService.eliminarMinimo(m.smn_id).subscribe({
            next: () => { this.toastService.exito('Mínimo eliminado'); this.recargar(); },
            error: () => this.toastService.error('No se pudo eliminar')
          })
        }
      ]
    });
    await alerta.present();
  }
}
