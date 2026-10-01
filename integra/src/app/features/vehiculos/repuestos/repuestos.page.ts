import { Component, OnInit } from '@angular/core';
import { Repuesto, TIPOS_VEHICULO } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  rpv_codigo: '', rpv_nombre: '', rpv_categoria: '', rpv_tipo_vehiculo: '', rpv_ubicacion: '',
  rpv_stock_actual: 0 as number, rpv_stock_minimo: 0 as number, rpv_costo_unitario: '0' as string | number, rpv_estado: 'activo'
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-repuestos',
  templateUrl: './repuestos.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class RepuestosPage implements OnInit {
  readonly tipos = TIPOS_VEHICULO;

  cargando = true;
  guardando = false;
  vista: 'listado' | 'form' = 'listado';
  repuestos: Repuesto[] = [];
  busqueda = '';
  filtroEstado = '';
  soloCriticos = false;
  editandoId: number | null = null;
  form = { ...FORM_VACIO };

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
    this.vehiculoService.listarRepuestos({
      q: this.busqueda.trim() || undefined,
      estado: this.filtroEstado || undefined,
      criticos: this.soloCriticos ? '1' : undefined
    }).subscribe({
      next: l => { this.repuestos = l; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar los repuestos'); }
    });
  }

  etiquetaTipo(t: string | null): string { return this.tipos.find(x => x.valor === t)?.etiqueta ?? '—'; }

  abrirNuevo(): void { this.editandoId = null; this.form = { ...FORM_VACIO }; this.vista = 'form'; }

  abrirEdicion(r: Repuesto): void {
    this.editandoId = r.rpv_id;
    this.form = {
      rpv_codigo: r.rpv_codigo, rpv_nombre: r.rpv_nombre, rpv_categoria: r.rpv_categoria ?? '',
      rpv_tipo_vehiculo: r.rpv_tipo_vehiculo ?? '', rpv_ubicacion: r.rpv_ubicacion ?? '',
      rpv_stock_actual: r.rpv_stock_actual, rpv_stock_minimo: r.rpv_stock_minimo,
      rpv_costo_unitario: r.rpv_costo_unitario, rpv_estado: r.rpv_estado
    };
    this.vista = 'form';
  }

  volver(): void { this.vista = 'listado'; }

  guardar(): void {
    const f = this.form;
    if (!f.rpv_codigo.trim() || !f.rpv_nombre.trim()) { this.toastService.advertencia('Completa código y nombre'); return; }
    const datos: Record<string, unknown> = { ...f };
    if (!this.editandoId) { delete datos['rpv_estado']; }
    this.guardando = true;
    const peticion = this.editandoId
      ? this.vehiculoService.actualizarRepuesto(this.editandoId, datos)
      : this.vehiculoService.crearRepuesto(datos);
    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito(this.editandoId ? 'Repuesto actualizado' : 'Repuesto registrado');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el repuesto');
      }
    });
  }
}
