import { Component, OnInit } from '@angular/core';
import { EnfermedadNotificable, EstadoNotificacion, NotificacionEpidemiologica } from '../../../core/models/epidemiologia.model';
import { EpidemiologiaService } from '../../../core/services/epidemiologia.service';
import { Medico } from '../../../core/models/medico.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  noe_ci: '',
  noe_paciente: '',
  noe_enfermedad_id: 0,
  noe_fecha_diagnostico: new Date().toISOString().slice(0, 10),
  noe_medico_id: null as number | null,
  noe_observaciones: ''
};

@Component({
  standalone: false,
  selector: 'app-epidemiologia-notificaciones',
  templateUrl: './notificaciones.page.html',
  styleUrls: ['./notificaciones.page.scss']
})
export class NotificacionesEpidemiologiaPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';

  notificaciones: NotificacionEpidemiologica[] = [];
  enfermedades: EnfermedadNotificable[] = [];
  medicos: Medico[] = [];

  terminoBusquedaCi = '';
  filtroEstado = '';

  form = { ...FORM_VACIO };

  constructor(
    private epidemiologiaService: EpidemiologiaService,
    private medicoService: MedicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.epidemiologiaService.listarCatalogo().subscribe(lista => this.enfermedades = lista.filter(e => e.enn_activo));
    this.medicoService.listarMedicos().subscribe(lista => this.medicos = lista);
  }

  private cargar(): void {
    this.cargando = true;
    this.epidemiologiaService.listarNotificaciones(this.terminoBusquedaCi || undefined, this.filtroEstado || undefined).subscribe({
      next: lista => {
        this.notificaciones = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar el registro de notificaciones');
      }
    });
  }

  buscar(): void {
    this.cargar();
  }

  limpiarBusqueda(): void {
    this.terminoBusquedaCi = '';
    this.filtroEstado = '';
    this.cargar();
  }

  nombreEnfermedad(id: number): string {
    return this.enfermedades.find(e => e.enn_id === id)?.enn_nombre ?? '—';
  }

  colorEstado(estado: EstadoNotificacion): string {
    return ({ notificada: 'primary', confirmada: 'success', descartada: 'danger' } as const)[estado];
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO, noe_enfermedad_id: this.enfermedades[0]?.enn_id ?? 0 };
    this.vista = 'nuevo';
  }

  volver(): void {
    this.vista = 'listado';
  }

  guardar(): void {
    if (!this.form.noe_ci || !this.form.noe_paciente || !this.form.noe_enfermedad_id || !this.form.noe_fecha_diagnostico) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.epidemiologiaService.crearNotificacion({
      ci: this.form.noe_ci,
      paciente: this.form.noe_paciente,
      enfermedadId: this.form.noe_enfermedad_id,
      fechaDiagnostico: this.form.noe_fecha_diagnostico,
      medicoId: this.form.noe_medico_id,
      observaciones: this.form.noe_observaciones || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Notificación registrada correctamente');
        this.cargar();
        this.volver();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la notificación');
      }
    });
  }

  cambiarEstado(n: NotificacionEpidemiologica, estado: EstadoNotificacion): void {
    if (n.noe_estado === estado) return;
    this.epidemiologiaService.actualizarEstadoNotificacion(n.noe_id, estado).subscribe({
      next: actualizada => {
        const idx = this.notificaciones.findIndex(x => x.noe_id === n.noe_id);
        if (idx >= 0) this.notificaciones[idx] = actualizada;
        this.toastService.exito('Estado actualizado');
      },
      error: () => this.toastService.error('No se pudo actualizar el estado de la notificación')
    });
  }
}
