import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription, catchError, exhaustMap, finalize, of } from 'rxjs';
import { FichajeService, SolicitudExtra } from './fichaje.service';
import { PlanificacionService } from '../../core/services/planificacion.service';
import { MedicoService } from '../../core/services/medico.service';
import { PadronService } from '../../core/services/padron.service';
import { Paciente } from '../../core/models/persona.model';
import { PlanificacionMedica } from '../../core/models/reserva.model';
import { ToastService } from '../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-cupos-extra',
  templateUrl: './cupos-extra.page.html',
  styleUrls: ['./fichaje.scss']
})
export class CuposExtraPage implements OnInit, OnDestroy {
  @Input() coordinacion?: boolean;

  esCoordinacion = false;
  solicitudes: SolicitudExtra[] = [];
  bloques: PlanificacionMedica[] = [];
  medicos = new Map<number, string>();
  limites: Record<number, number> = {};
  ocupado = false;
  error = '';

  terminoPaciente = '';
  pacientesEncontrados: Paciente[] = [];
  pacienteSeleccionado: Paciente | null = null;
  planificacionId: number | null = null;
  horasBloque: string[] = [];
  horaSeleccionada = '';
  motivo = '';

  private actualizaciones?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private fichaje: FichajeService,
    private planificaciones: PlanificacionService,
    private catalogos: MedicoService,
    private padron: PadronService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.esCoordinacion = this.coordinacion ?? this.route.snapshot.data['coordinacion'] === true;
    this.iniciarSuscripciones();
  }

  ionViewWillEnter(): void {
    this.esCoordinacion = this.coordinacion ?? this.route.snapshot.data['coordinacion'] === true;
    this.iniciarSuscripciones();
  }

  ionViewDidLeave(): void {
    this.actualizaciones?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  buscarPaciente(): void {
    const q = this.terminoPaciente.trim();
    if (q.length < 2) {
      this.pacientesEncontrados = [];
      return;
    }
    this.padron.buscarPacientes({ q, limit: 8 }).subscribe({
      next: res => {
        this.pacientesEncontrados = res.items.slice(0, 8);
      },
      error: () => {
        this.pacientesEncontrados = [];
      }
    });
  }

  seleccionarPaciente(paciente: Paciente): void {
    this.pacienteSeleccionado = paciente;
    this.pacientesEncontrados = [];
    this.terminoPaciente = `${paciente.nombreCompleto} (${paciente.numeroDocumento ?? 'S/D'})`;
  }

  onBloqueChange(): void {
    const bloque = this.bloques.find(b => b.pln_id === Number(this.planificacionId));
    if (!bloque) {
      this.horasBloque = [];
      this.horaSeleccionada = '';
      return;
    }
    const [hi, mi] = bloque.pln_hora_inicio.split(':').map(Number);
    const [hf, mf] = bloque.pln_hora_fin.split(':').map(Number);
    const inicio = hi * 60 + mi;
    const fin = hf * 60 + mf;
    const duracion = bloque.pln_duracion_cita_minutos || 20;
    const horas: string[] = [];
    for (let m = inicio; m + duracion <= fin; m += duracion) {
      const h = String(Math.floor(m / 60)).padStart(2, '0');
      const min = String(m % 60).padStart(2, '0');
      horas.push(`${h}:${min}`);
    }
    this.horasBloque = horas;
    this.horaSeleccionada = horas[0] ?? '';
  }

  enviarSolicitud(): void {
    if (!this.pacienteSeleccionado || !this.planificacionId || !this.horaSeleccionada || this.motivo.trim().length < 3) {
      this.toast.advertencia('Completa paciente, bloque con cupo extra, hora y motivo (mínimo 3 caracteres).');
      return;
    }
    this.ocupado = true;
    this.fichaje.solicitarExtra({
      personaId: this.pacienteSeleccionado.id,
      planificacionId: Number(this.planificacionId),
      hora: this.horaSeleccionada,
      motivo: this.motivo.trim(),
    }).pipe(finalize(() => {
      this.ocupado = false;
    })).subscribe({
      next: () => {
        this.toast.exito('Solicitud de cupo extraordinario enviada.');
        this.pacienteSeleccionado = null;
        this.terminoPaciente = '';
        this.planificacionId = null;
        this.horasBloque = [];
        this.horaSeleccionada = '';
        this.motivo = '';
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar la solicitud.')
    });
  }

  resolver(solicitud: SolicitudExtra, autorizar: boolean): void {
    this.ocupado = true;
    this.fichaje.resolverExtra(solicitud.id, autorizar).pipe(finalize(() => {
      this.ocupado = false;
    })).subscribe({
      next: () => this.toast.exito(autorizar ? 'Cupo autorizado y ficha generada.' : 'Solicitud rechazada.'),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo resolver la solicitud.')
    });
  }

  guardarLimite(bloque: PlanificacionMedica): void {
    this.ocupado = true;
    this.fichaje.configurarExtra(bloque.pln_id, Number(this.limites[bloque.pln_id] ?? 0)).pipe(finalize(() => {
      this.ocupado = false;
    })).subscribe({
      next: () => {
        this.toast.exito('Límite de cupos extraordinarios guardado.');
        this.cargarBloques();
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar el límite.')
    });
  }

  get bloquesParaSolicitud(): PlanificacionMedica[] {
    return this.bloques.filter(b => (b.pln_cupos_extra ?? 0) > 0);
  }

  private iniciarSuscripciones(): void {
    this.ionViewDidLeave();
    this.actualizaciones = this.fichaje.cambios(this.esCoordinacion ? 'horarios' : 'turnos').pipe(
      exhaustMap(() => this.fichaje.solicitudesExtra(this.esCoordinacion).pipe(catchError(error => {
        this.error = error?.error?.error?.message ?? 'No se pudieron cargar las solicitudes.';
        return of(null);
      })))
    ).subscribe(solicitudes => {
      this.solicitudes = solicitudes ?? [];
      if (solicitudes) this.error = '';
    });

    this.cargarBloques();
    this.actualizaciones.add(this.catalogos.listarMedicos().subscribe({
      next: medicos => {
        this.medicos = new Map(medicos.map(m => [m.mdc_id, `Dr. ${m.mdc_nombre} ${m.mdc_apellido_paterno}`]));
      },
      error: () => this.toast.error('No se pudo cargar el catálogo de profesionales.')
    }));
  }

  private cargarBloques(): void {
    this.actualizaciones?.add(this.planificaciones.consultarPlanificaciones().subscribe({
      next: bloques => {
        const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
        this.bloques = bloques.filter(b => b.pln_estado === 'activo' && b.pln_fecha >= hoy);
        this.limites = {};
        for (const bloque of this.bloques) {
          this.limites[bloque.pln_id] = bloque.pln_cupos_extra ?? 0;
        }
      },
      error: () => this.toast.error('No se pudieron cargar los bloques.')
    }));
  }
}
