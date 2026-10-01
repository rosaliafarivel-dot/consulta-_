import { Component, OnInit } from '@angular/core';
import {
  LineaRepuestoMantenimiento, Mantenimiento, MantenimientoDetalle, Repuesto, Taller, VehiculoParaMantenimiento
} from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-vehiculos-mantenimientos',
  templateUrl: './mantenimientos.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class MantenimientosPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' | 'detalle' = 'listado';

  mantenimientos: Mantenimiento[] = [];
  filtroEstado = '';

  // Alta
  vehiculos: VehiculoParaMantenimiento[] = [];
  talleres: Taller[] = [];
  form = { mtv_vehiculo_id: null as number | null, mtv_taller_id: null as number | null, mtv_tipo: 'preventivo', mtv_descripcion: '', mtv_kilometraje_ingreso: null as number | null };

  // Detalle
  detalle: MantenimientoDetalle | null = null;
  repuestosDisponibles: Repuesto[] = [];
  formRepuesto = { rpv_id: null as number | null, mrv_cantidad: 1 };
  cerrando = false;
  formCierre = { mtv_estado_vehiculo: 'disponible', mtv_costo_mano_obra: '' as string | number };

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
    this.vehiculoService.listarMantenimientos({ estado: this.filtroEstado || undefined }).subscribe({
      next: lista => { this.mantenimientos = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar los mantenimientos'); }
    });
  }

  etiquetaTipo(t: string): string { return t === 'preventivo' ? 'Preventivo' : 'Correctivo'; }

  // ── Alta (HU-18) ─────────────────────────────────────────────────
  abrirNuevo(): void {
    this.form = { mtv_vehiculo_id: null, mtv_taller_id: null, mtv_tipo: 'preventivo', mtv_descripcion: '', mtv_kilometraje_ingreso: null };
    this.vehiculoService.listarVehiculosParaMantenimiento().subscribe(l => this.vehiculos = l);
    this.vehiculoService.listarTalleres({ activos: '1' }).subscribe(l => this.talleres = l);
    this.vista = 'nuevo';
  }

  /** Al elegir el vehículo se propone su kilometraje actual. */
  alElegirVehiculo(): void {
    const v = this.vehiculos.find(x => x.veh_id === this.form.mtv_vehiculo_id);
    if (v) { this.form.mtv_kilometraje_ingreso = v.veh_kilometraje; }
  }

  guardarNuevo(): void {
    const f = this.form;
    if (!f.mtv_vehiculo_id || !f.mtv_taller_id || f.mtv_kilometraje_ingreso === null || !f.mtv_descripcion.trim()) {
      this.toastService.advertencia('Completa vehículo, taller, descripción y kilometraje');
      return;
    }
    this.guardando = true;
    this.vehiculoService.crearMantenimiento({ ...f }).subscribe({
      next: m => {
        this.guardando = false;
        this.toastService.exito('Mantenimiento registrado');
        this.cargar();
        this.detalle = m;
        this.prepararDetalle();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el mantenimiento');
      }
    });
  }

  // ── Detalle, repuestos (HU-19) y cierre (HU-20) ──────────────────
  verDetalle(m: Mantenimiento): void {
    this.vehiculoService.obtenerMantenimiento(m.mtv_id).subscribe({
      next: d => { this.detalle = d; this.prepararDetalle(); },
      error: () => this.toastService.error('No se pudo cargar el mantenimiento')
    });
  }

  private prepararDetalle(): void {
    this.vista = 'detalle';
    this.cerrando = false;
    this.formRepuesto = { rpv_id: null, mrv_cantidad: 1 };
    this.formCierre = { mtv_estado_vehiculo: 'disponible', mtv_costo_mano_obra: this.detalle?.mtv_costo_mano_obra ?? '' };
    if (this.detalle?.mtv_estado === 'en_proceso' && this.puedeGestionar) { this.cargarRepuestosDisponibles(); }
  }

  private cargarRepuestosDisponibles(): void {
    this.vehiculoService.listarRepuestos({ disponibles: '1' }).subscribe(l => this.repuestosDisponibles = l);
  }

  /** Repuestos que aún no están en este mantenimiento (un repuesto entra una sola vez). */
  get repuestosSeleccionables(): Repuesto[] {
    const usados = new Set((this.detalle?.repuestos ?? []).map(l => l.rpv_id));
    return this.repuestosDisponibles.filter(r => !usados.has(r.rpv_id));
  }

  get repuestoElegido(): Repuesto | undefined {
    return this.repuestosDisponibles.find(r => r.rpv_id === this.formRepuesto.rpv_id);
  }

  agregarRepuesto(): void {
    if (!this.detalle || !this.formRepuesto.rpv_id || !(this.formRepuesto.mrv_cantidad >= 1)) {
      this.toastService.advertencia('Selecciona un repuesto y una cantidad');
      return;
    }
    this.guardando = true;
    this.vehiculoService.registrarRepuestoMantenimiento(this.detalle.mtv_id, {
      rpv_id: this.formRepuesto.rpv_id, mrv_cantidad: this.formRepuesto.mrv_cantidad
    }).subscribe({
      next: d => {
        this.guardando = false;
        this.detalle = d;
        this.formRepuesto = { rpv_id: null, mrv_cantidad: 1 };
        this.cargarRepuestosDisponibles();
        this.toastService.exito('Repuesto registrado y stock descontado');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el repuesto');
      }
    });
  }

  confirmarCierre(): void {
    if (!this.detalle) { return; }
    this.guardando = true;
    this.vehiculoService.cerrarMantenimiento(this.detalle.mtv_id, {
      mtv_estado_vehiculo: this.formCierre.mtv_estado_vehiculo,
      mtv_costo_mano_obra: this.formCierre.mtv_costo_mano_obra
    }).subscribe({
      next: d => {
        this.guardando = false;
        this.detalle = d;
        this.cerrando = false;
        this.toastService.exito('Mantenimiento finalizado');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cerrar el mantenimiento');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.detalle = null;
  }

  trackLinea(_: number, l: LineaRepuestoMantenimiento): number { return l.rpv_id; }
}
