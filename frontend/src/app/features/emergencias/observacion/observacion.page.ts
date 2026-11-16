import { Component, OnInit } from '@angular/core';
import { EmergenciaService, PacienteObservacion } from '../../../core/services/emergencia.service';
import { InternacionService } from '../../../core/services/internacion.service';
import { Cama } from '../../../core/models/internacion.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-observacion-emergencia',
  templateUrl: './observacion.page.html',
  styleUrls: ['./observacion.page.scss']
})
export class ObservacionEmergenciaPage implements OnInit {
  pacientes: PacienteObservacion[] = [];
  cargando = true;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;

  vista: 'listado' | 'detalle' | 'alta' = 'listado';
  seleccionado: PacienteObservacion | null = null;
  notaEstado = '';
  camasDisponibles: Cama[] = [];

  readonly estados: PacienteObservacion['estado'][] = ['estable', 'mejorando', 'critico'];

  constructor(
    private emergenciaService: EmergenciaService,
    private internacionService: InternacionService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.emergenciaService.listarObservacion().subscribe(lista => {
      this.pacientes = lista.filter(p => !p.dadoDeAlta);
      this.cargando = false;
      // Mantener seleccionado sincronizado si sigue en la lista (tras mutaciones).
      if (this.seleccionado) {
        const id = this.seleccionado.id;
        this.seleccionado = this.pacientes.find(p => p.id === id) ?? null;
        if (!this.seleccionado) {
          this.pagina = 1;
          this.volver();
        }
      }
    });
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { estable: 'success', mejorando: 'primary', critico: 'danger' };
    return m[estado] ?? 'medium';
  }

  iconoEstado(estado: string): string {
    const m: Record<string, string> = { estable: 'checkmark-circle-outline', mejorando: 'trending-up-outline', critico: 'alert-circle-outline' };
    return m[estado] ?? 'ellipse-outline';
  }

  ocupadas(): number { return this.pacientes.length; }

  etiquetaEstado(estado: string): string {
    return estado === 'critico' ? 'Crítico' : estado.charAt(0).toUpperCase() + estado.slice(1);
  }

  volverAlDetalle(): void { this.vista = 'detalle'; }

  verDetalle(p: PacienteObservacion): void {
    this.seleccionado = p;
    this.notaEstado = '';
    this.vista = 'detalle';
  }

  volver(): void {
    this.seleccionado = null;
    this.vista = 'listado';
  }

  cambiarEstado(nuevoEstado: PacienteObservacion['estado']): void {
    if (!this.seleccionado) return;
    this.emergenciaService.actualizarEstadoObservacion(this.seleccionado.id, nuevoEstado, this.notaEstado).subscribe({
      next: () => {
        this.notaEstado = '';
        this.toast.exito('Estado actualizado');
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado')
    });
  }

  abrirAlta(): void {
    if (!this.seleccionado) return;
    this.vista = 'alta';
    this.internacionService.camasDisponibles().subscribe(camas => {
      this.camasDisponibles = camas;
    });
  }

  darDeAltaSinInternacion(): void {
    if (!this.seleccionado) return;
    this.emergenciaService.darDeAlta(this.seleccionado.id, this.notaEstado || 'Alta médica desde observación').subscribe({
      next: () => {
        this.toast.exito('Paciente dado de alta');
        this.volver();
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo dar de alta al paciente')
    });
  }

  internar(cama: Cama): void {
    if (!this.seleccionado) return;
    const seleccionado = this.seleccionado;
    this.internacionService.crearInternacionDesdeEmergencia(seleccionado, cama.cms_id).subscribe({
      next: () => {
        this.emergenciaService.darDeAlta(seleccionado.id, `Transferido a internación, cama ${cama.cms_numero}`).subscribe({
          next: () => {
            this.toast.exito(`Paciente transferido a internación — cama ${cama.cms_numero}`);
            this.volver();
          },
          error: err => this.toast.error(err?.error?.error?.message ?? 'La internación se creó, pero no se pudo cerrar el caso de observación')
        });
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo transferir al paciente a internación')
    });
  }
}
