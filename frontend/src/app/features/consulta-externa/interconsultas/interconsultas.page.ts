import { especialidadesUnicas, mismaEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, OnInit } from '@angular/core';
import { combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Interconsulta } from '../../../core/models/clinico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { PadronService } from '../../../core/services/padron.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

/** Fila del listado de pacientes admitidos hoy (para solicitar una interconsulta a partir de ellos). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  consultorioNombre: string;
}

@Component({
  standalone: false,
  selector: 'app-interconsultas',
  templateUrl: './interconsultas.page.html',
  styleUrls: ['./interconsultas.page.scss']
})
export class InterconsultasPage implements OnInit {
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  interconsultas: Interconsulta[] = [];
  cargando = true;
  vista: 'listado' | 'seleccion-paciente' | 'detalle' | 'nuevo' = 'listado';
  enviada = false;

  form = { especialidadId: null as number | null, motivo: '', urgente: false };

  paciente: PacienteContexto | null = null;

  seleccionada: Interconsulta | null = null;
  formGestion = { estado: 'pendiente' as Interconsulta['itc_estado'], respuesta: '' };
  gestionGuardada = false;

  /** Paso previo a "nueva interconsulta" cuando no hay paciente en contexto: elegir uno de los admitidos hoy. */
  especialidadAdmisionId: number | null = null;
  readonly fechaValidacion = this.hoy();
  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  constructor(
    private medicoService: MedicoService,
    private pacienteContexto: PacienteContextoService,
    private interconsultaService: InterconsultaService,
    private padron: PadronService,
    private reservaService: ReservaService,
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
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });
  }

  abrirNuevo(): void {
    this.form = { especialidadId: null, motivo: '', urgente: false };
    this.enviada = false;

    // Si ya hay un paciente en contexto (p. ej. viene de Signos Vitales/Consulta), se
    // usa directamente; si no, primero debe elegirse uno de los admitidos hoy.
    if (this.pacienteContexto.pacienteActual) {
      this.paciente = this.pacienteContexto.pacienteActual;
      this.vista = 'nuevo';
      return;
    }
    this.especialidadAdmisionId = null;
    this.pacientesAtendidos = [];
    this.vista = 'seleccion-paciente';
  }

  onEspecialidadAdmisionChange(): void {
    this.cargarPacientesAtendidos();
  }

  /** Carga los pacientes admitidos hoy (reserva en estado 'atendida') para la especialidad elegida. */
  private cargarPacientesAtendidos(): void {
    if (!this.especialidadAdmisionId) {
      this.pacientesAtendidos = [];
      return;
    }
    this.cargandoPacientes = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadAdmisionId) &&
          r.rsr_fecha === this.fechaValidacion &&
          r.rsr_estado === 'atendida'
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (PacienteAtendido | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearPaciente(r, p)),
            // Una persona que ya no está en el padrón no debe tumbar todo el worklist.
            catchError(() => of(null))
          )))
      )
    ).subscribe({
      next: filas => {
        this.pacientesAtendidos = filas.filter((f): f is PacienteAtendido => !!f);
        this.cargandoPacientes = false;
      },
      error: () => {
        this.pacientesAtendidos = [];
        this.cargandoPacientes = false;
      }
    });
  }

  private mapearPaciente(r: Reserva, p: Paciente): PacienteAtendido {
    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—'
    };
  }

  /** Selecciona un paciente admitido hoy y continúa a "nueva interconsulta" para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = 'nuevo';
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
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
