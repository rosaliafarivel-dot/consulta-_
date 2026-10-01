import { Component, OnInit } from '@angular/core';
import { AsignacionDisponible, SalidaVehiculo } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  slv_asignacion_id: null as number | null,
  slv_kilometraje_salida: null as number | null,
  slv_destino: '',
  slv_motivo: '',
  slv_unidad_solicitante: '',
  slv_nombre_autoriza: '',
  slv_vale_combustible: '',
  slv_litros_combustible: '' as string | number,
  slv_observaciones: ''
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-salidas',
  templateUrl: './salidas.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class SalidasPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nueva' = 'listado';

  salidas: SalidaVehiculo[] = [];
  filtroEstado = '';

  asignaciones: AsignacionDisponible[] = [];
  form = { ...FORM_VACIO };

  registrando: SalidaVehiculo | null = null;
  formEntrada = { etv_kilometraje_entrada: null as number | null, etv_observaciones: '' };

  constructor(
    private vehiculoService: VehiculoService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  get puedeGestionar(): boolean {
    return ['admin', 'transporte'].includes(this.authService.obtenerRolActual()?.rls_codigo ?? '');
  }

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.vehiculoService.listarSalidas(this.filtroEstado || undefined).subscribe({
      next: lista => { this.salidas = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar las salidas'); }
    });
  }

  abrirNueva(): void {
    this.form = { ...FORM_VACIO };
    this.vehiculoService.listarAsignacionesDisponibles().subscribe(l => this.asignaciones = l);
    this.vista = 'nueva';
  }

  /** Al elegir la asignación se propone el kilometraje actual del vehículo. */
  alElegirAsignacion(): void {
    const a = this.asignaciones.find(x => x.asv_id === this.form.slv_asignacion_id);
    if (a) { this.form.slv_kilometraje_salida = a.veh_kilometraje; }
  }

  volver(): void { this.vista = 'listado'; }

  guardar(): void {
    const f = this.form;
    if (!f.slv_asignacion_id || f.slv_kilometraje_salida === null || !f.slv_destino.trim() || !f.slv_motivo.trim()) {
      this.toastService.advertencia('Completa asignación, kilometraje, destino y motivo');
      return;
    }
    this.guardando = true;
    this.vehiculoService.crearSalida({ ...f }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Salida registrada');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la salida');
      }
    });
  }

  abrirEntrada(s: SalidaVehiculo): void {
    this.registrando = s;
    this.formEntrada = { etv_kilometraje_entrada: s.slv_kilometraje_salida, etv_observaciones: '' };
  }

  confirmarEntrada(): void {
    if (!this.registrando || this.formEntrada.etv_kilometraje_entrada === null) {
      this.toastService.advertencia('Ingresa el kilometraje de entrada');
      return;
    }
    this.guardando = true;
    this.vehiculoService.registrarEntrada(this.registrando.slv_id, {
      etv_kilometraje_entrada: this.formEntrada.etv_kilometraje_entrada,
      etv_observaciones: this.formEntrada.etv_observaciones.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.registrando = null;
        this.toastService.exito('Entrada registrada');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la entrada');
      }
    });
  }
}
