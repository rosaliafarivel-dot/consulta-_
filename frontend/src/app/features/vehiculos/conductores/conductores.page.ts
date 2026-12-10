import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Conductor, CuentaChoferVehiculo } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  cnd_nombre_completo: '',
  cnd_ci: '',
  cnd_numero_licencia: '',
  cnd_categoria_licencia: 'B',
  cnd_fecha_vencimiento_licencia: '',
  cnd_telefono: '',
  cnd_correo: '',
  cnd_usuario_id: null as number | null
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-conductores',
  templateUrl: './conductores.page.html',
  styleUrls: ['../vehiculos.shared.scss', './conductores.page.scss']
})
export class ConductoresPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'form' = 'listado';

  conductores: Conductor[] = [];
  cuentasChofer: CuentaChoferVehiculo[] = [];
  busqueda = '';
  filtroEstado = '';

  editandoId: number | null = null;
  form = { ...FORM_VACIO };

  constructor(
    private vehiculoService: VehiculoService,
    private authService: AuthService,
    private toastService: ToastService,
    private alertController: AlertController
  ) {}

  get puedeGestionar(): boolean {
    return ['admin', 'transporte'].includes(this.authService.obtenerRolActual()?.rls_codigo ?? '');
  }

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.vehiculoService.listarConductores({
      q: this.busqueda.trim() || undefined,
      estado: this.filtroEstado || undefined
    }).subscribe({
      next: lista => { this.conductores = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar los conductores'); }
    });
  }

  filtrarEstado(estado: string): void {
    this.filtroEstado = estado;
    this.cargar();
  }

  inicialesConductor(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '—';
    return `${partes[0][0]}${partes.length > 1 ? partes[partes.length - 1][0] : ''}`.toLocaleUpperCase();
  }

  formatearVencimiento(fecha: string): string {
    if (!fecha) return '—';
    const coincidencia = fecha.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return coincidencia ? `${coincidencia[3]}/${coincidencia[2]}/${coincidencia[1]}` : fecha;
  }

  abrirNuevo(): void {
    this.editandoId = null;
    this.form = { ...FORM_VACIO };
    this.cargarCuentasChofer();
    this.vista = 'form';
  }

  abrirEdicion(c: Conductor): void {
    this.editandoId = c.cnd_id;
    this.form = {
      cnd_nombre_completo: c.cnd_nombre_completo, cnd_ci: c.cnd_ci, cnd_numero_licencia: c.cnd_numero_licencia,
      cnd_categoria_licencia: c.cnd_categoria_licencia, cnd_fecha_vencimiento_licencia: c.cnd_fecha_vencimiento_licencia,
      cnd_telefono: c.cnd_telefono ?? '', cnd_correo: c.cnd_correo ?? '', cnd_usuario_id: c.cnd_usuario_id ?? null
    };
    this.cargarCuentasChofer(c.cnd_id);
    this.vista = 'form';
  }

  volver(): void { this.vista = 'listado'; }

  private cargarCuentasChofer(conductorId?: number): void {
    this.vehiculoService.listarCuentasChofer(conductorId).subscribe({
      next: cuentas => {
        this.cuentasChofer = cuentas;
        if (this.form.cnd_usuario_id && !cuentas.some(c => c.srs_id === this.form.cnd_usuario_id)) {
          const actual = this.conductores.find(c => c.cnd_id === conductorId);
          if (actual?.cnd_usuario_id === this.form.cnd_usuario_id) {
            this.cuentasChofer = [{
              srs_id: this.form.cnd_usuario_id,
              srs_nombre: actual.cnd_usuario_nombre?.split(' ')[0] ?? 'Cuenta',
              srs_apellido: actual.cnd_usuario_nombre?.split(' ').slice(1).join(' ') ?? 'vinculada',
              srs_usuario: actual.cnd_usuario ?? '',
              srs_establecimiento_id: null
            }, ...cuentas];
          }
        }
      },
      error: () => { this.cuentasChofer = []; this.toastService.error('No se pudieron cargar las cuentas de chofer'); }
    });
  }

  guardar(): void {
    const f = this.form;
    if (!f.cnd_nombre_completo.trim() || !f.cnd_ci.trim() || !f.cnd_numero_licencia.trim() || !f.cnd_fecha_vencimiento_licencia) {
      this.toastService.advertencia('Completa nombre, cédula, licencia y vencimiento');
      return;
    }
    this.guardando = true;
    const peticion = this.editandoId
      ? this.vehiculoService.actualizarConductor(this.editandoId, f as Partial<Conductor>)
      : this.vehiculoService.crearConductor(f as Partial<Conductor>);
    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito(this.editandoId ? 'Conductor actualizado' : 'Conductor registrado');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el conductor');
      }
    });
  }

  async alternarEstado(c: Conductor): Promise<void> {
    const nuevo = c.cnd_estado === 'activo' ? 'inactivo' : 'activo';
    const alerta = await this.alertController.create({
      header: nuevo === 'inactivo' ? 'Desactivar conductor' : 'Activar conductor',
      message: `¿${nuevo === 'inactivo' ? 'Desactivar' : 'Activar'} a ${c.cnd_nombre_completo}?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: () => this.vehiculoService.cambiarEstadoConductor(c.cnd_id, nuevo).subscribe({
            next: () => { this.toastService.exito('Estado actualizado'); this.cargar(); },
            error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo cambiar el estado')
          })
        }
      ]
    });
    await alerta.present();
  }
}
