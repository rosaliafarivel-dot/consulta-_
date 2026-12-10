import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AsignacionVehiculo, Conductor, Vehiculo } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-vehiculos-asignaciones',
  templateUrl: './asignaciones.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class AsignacionesPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nueva' = 'listado';

  asignaciones: AsignacionVehiculo[] = [];
  filtroEstado = '';

  vehiculosDisponibles: Vehiculo[] = [];
  conductoresDisponibles: Conductor[] = [];
  form = { asv_vehiculo_id: null as number | null, asv_conductor_id: null as number | null, asv_observaciones_inicio: '' };

  cerrando: AsignacionVehiculo | null = null;
  formCierre = { asv_estado_vehiculo: 'disponible', asv_observaciones_cierre: '' };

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
    this.vehiculoService.listarAsignaciones(this.filtroEstado || undefined).subscribe({
      next: lista => { this.asignaciones = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar las asignaciones'); }
    });
  }

  abrirNueva(): void {
    this.form = { asv_vehiculo_id: null, asv_conductor_id: null, asv_observaciones_inicio: '' };
    this.vehiculosDisponibles = [];
    this.conductoresDisponibles = [];
    this.vista = 'nueva';
    forkJoin({
      vehiculos: this.vehiculoService.listarVehiculos({ estado: 'disponible' }),
      conductores: this.vehiculoService.listarConductoresDisponibles(),
      asignaciones: this.vehiculoService.listarAsignaciones('activa')
    }).subscribe({
      next: ({ vehiculos, conductores, asignaciones }) => {
        const vehiculosOcupados = new Set(asignaciones.map(a => a.asv_vehiculo_id));
        const conductoresOcupados = new Set(asignaciones.map(a => a.asv_conductor_id));
        this.vehiculosDisponibles = vehiculos.filter(v => v.veh_estado === 'disponible' && !vehiculosOcupados.has(v.veh_id));
        this.conductoresDisponibles = conductores.filter(c => c.cnd_estado === 'activo' && !c.cnd_licencia_vencida && !conductoresOcupados.has(c.cnd_id));
      },
      error: () => this.toastService.error('No se pudieron cargar las opciones disponibles para la asignación')
    });
  }

  volver(): void { this.vista = 'listado'; }

  guardar(): void {
    if (!this.form.asv_vehiculo_id || !this.form.asv_conductor_id) {
      this.toastService.advertencia('Selecciona un vehículo y un conductor');
      return;
    }
    this.guardando = true;
    this.vehiculoService.crearAsignacion({
      asv_vehiculo_id: this.form.asv_vehiculo_id,
      asv_conductor_id: this.form.asv_conductor_id,
      asv_observaciones_inicio: this.form.asv_observaciones_inicio.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Asignación registrada');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la asignación');
      }
    });
  }

  abrirCierre(a: AsignacionVehiculo): void {
    this.cerrando = a;
    this.formCierre = { asv_estado_vehiculo: 'disponible', asv_observaciones_cierre: '' };
  }

  confirmarCierre(): void {
    if (!this.cerrando) { return; }
    this.guardando = true;
    this.vehiculoService.cerrarAsignacion(this.cerrando.asv_id, {
      asv_estado_vehiculo: this.formCierre.asv_estado_vehiculo,
      asv_observaciones_cierre: this.formCierre.asv_observaciones_cierre.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.cerrando = null;
        this.toastService.exito('Asignación cerrada');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cerrar la asignación');
      }
    });
  }
}
