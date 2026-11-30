import { Component, OnInit } from '@angular/core';
import { Taller } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  tlv_nombre: '', tlv_tipo: 'interno', tlv_empresa_externa: '', tlv_especialidad: '', tlv_telefono: '', tlv_estado: 'activo'
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-talleres',
  templateUrl: './talleres.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class TalleresPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'form' = 'listado';
  talleres: Taller[] = [];
  filtroEstado = '';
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
    this.vehiculoService.listarTalleres({ estado: this.filtroEstado || undefined }).subscribe({
      next: l => { this.talleres = l; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar los talleres'); }
    });
  }

  abrirNuevo(): void { this.editandoId = null; this.form = { ...FORM_VACIO }; this.vista = 'form'; }

  abrirEdicion(t: Taller): void {
    this.editandoId = t.tlv_id;
    this.form = {
      tlv_nombre: t.tlv_nombre, tlv_tipo: t.tlv_tipo, tlv_empresa_externa: t.tlv_empresa_externa ?? '',
      tlv_especialidad: t.tlv_especialidad ?? '', tlv_telefono: t.tlv_telefono ?? '', tlv_estado: t.tlv_estado
    };
    this.vista = 'form';
  }

  volver(): void { this.vista = 'listado'; }

  guardar(): void {
    const f = this.form;
    if (!f.tlv_nombre.trim()) { this.toastService.advertencia('Ingresa el nombre del taller'); return; }
    if (f.tlv_tipo === 'externo' && !f.tlv_empresa_externa.trim()) { this.toastService.advertencia('Indica la empresa externa'); return; }
    const datos: Record<string, unknown> = { ...f };
    if (!this.editandoId) { delete datos['tlv_estado']; }
    this.guardando = true;
    const peticion = this.editandoId
      ? this.vehiculoService.actualizarTaller(this.editandoId, datos as Partial<Taller>)
      : this.vehiculoService.crearTaller(datos as Partial<Taller>);
    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito(this.editandoId ? 'Taller actualizado' : 'Taller registrado');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el taller');
      }
    });
  }
}
