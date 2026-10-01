import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Especialidad } from '../../../core/models/medico.model';
import { Interconsulta } from '../../../core/models/clinico.model';
import { MedicoService } from '../../../core/services/medico.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-interconsultas',
  templateUrl: './interconsultas.page.html',
  styleUrls: ['./interconsultas.page.scss']
})
export class InterconsultasPage implements OnInit {
  especialidades: Especialidad[] = [];
  interconsultas: Interconsulta[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  enviada = false;

  form = { especialidadId: null as number | null, motivo: '', urgente: false };

  paciente: PacienteContexto | null = null;

  seleccionada: Interconsulta | null = null;
  formGestion = { estado: 'pendiente' as Interconsulta['itc_estado'], respuesta: '' };
  gestionGuardada = false;

  constructor(
    private medicoService: MedicoService,
    private pacienteContexto: PacienteContextoService,
    private interconsultaService: InterconsultaService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    combineLatest([
      this.medicoService.listarEspecialidades(),
      this.interconsultaService.listarInterconsultas()
    ]).subscribe(([especialidades, interconsultas]) => {
      this.especialidades = especialidades;
      this.interconsultas = interconsultas;
      this.cargando = false;
    });
  }

  abrirNuevo(): void {
    this.form = { especialidadId: null, motivo: '', urgente: false };
    this.enviada = false;
    this.vista = 'nuevo';
  }

  enviar(): void {
    if (!this.form.especialidadId || !this.form.motivo.trim()) return;
    const usuario = this.authService.obtenerUsuarioActual();
    this.interconsultaService.crear({
      itc_paciente_id: this.paciente?.id ?? null,
      itc_paciente_nombre: this.paciente?.nombreCompleto ?? 'Paciente sin identificar',
      itc_medico_solicitante: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      itc_especialidad_id: this.form.especialidadId,
      itc_motivo: this.form.motivo,
      itc_urgente: this.form.urgente
    }).subscribe({
      next: () => {
        this.enviada = true;
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la interconsulta')
    });
  }

  verDetalle(ic: Interconsulta): void {
    this.seleccionada = ic;
    this.formGestion = { estado: ic.itc_estado, respuesta: ic.itc_respuesta ?? '' };
    this.gestionGuardada = false;
    this.vista = 'detalle';
  }

  guardarGestion(): void {
    if (!this.seleccionada) return;
    this.interconsultaService.actualizarGestion(this.seleccionada.itc_id, this.formGestion.estado, this.formGestion.respuesta)
      .subscribe({
        next: actualizada => {
          this.seleccionada = actualizada;
          this.gestionGuardada = true;
        },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la gestión de la interconsulta')
      });
  }

  volver(): void {
    this.vista = 'listado';
    this.enviada = false;
    this.seleccionada = null;
    this.gestionGuardada = false;
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  colorEstado(estado: string): string {
    return ({ pendiente: 'warning', aceptada: 'primary', rechazada: 'danger', resuelta: 'success' } as any)[estado] ?? 'medium';
  }

  iconoEstado(estado: string): string {
    return ({ pendiente: 'time-outline', aceptada: 'checkmark-circle-outline', rechazada: 'close-circle-outline', resuelta: 'checkmark-done-outline' } as any)[estado] ?? 'ellipse-outline';
  }

  etiquetaEstado(estado: string): string {
    return ({ pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada', resuelta: 'Resuelta' } as any)[estado] ?? estado;
  }
}
