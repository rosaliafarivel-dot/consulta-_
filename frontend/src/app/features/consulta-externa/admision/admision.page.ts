import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Paciente } from '../../../core/models/persona.model';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Reserva } from '../../../core/models/reserva.model';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { ConsultaExternaService } from '../../../core/services/consulta-externa.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';

/** Fila del listado de fichas de hoy para la especialidad elegida. */
interface FichaHoy {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  consultorioNombre: string;
  estadoEtiqueta: string;
  /** Solo las citas sin ingreso de Recepción y aún confirmadas pueden iniciar atención. */
  habilitada: boolean;
}

/**
 * Admisión restringida por ficha del día: solo se puede admitir a quien tenga una
 * reserva real, de hoy, en la especialidad elegida — no cualquier CI válido (antes
 * bastaba con que el CI existiera en el padrón).
 */
@Component({
  standalone: false,
  selector: 'app-admision',
  templateUrl: './admision.page.html',
  styleUrls: ['./admision.page.scss']
})
export class AdmisionPage implements OnInit {
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | null = null;
  cargandoEspecialidades = true;

  /** Fecha contra la que se validan las fichas — siempre hoy, de solo lectura (no es un filtro editable). */
  readonly fechaValidacion = this.hoy();

  /** Fichas (reservas confirmadas o ya atendidas) de hoy para la especialidad elegida. */
  fichasHoy: FichaHoy[] = [];
  cargandoFichas = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  /** Persona de la ficha seleccionada, tal como viene del padrón. */
  persona: Paciente | null = null;
  reservaHoy: Reserva | null = null;

  admitiendo = false;
  admitido = false;

  // [PREVIEW cbc7d79] Filtro de rol afiliado / desafiliados y bajas (aditivo)
  filtroRolAfiliado: 'TODOS' | 'TITULAR' | 'BENEFICIARIO' | 'DESAFILIADOS' = 'TODOS';
  sinCoberturaAtendidos: Paciente[] = [];
  bajasPreview: unknown[] = [];

  constructor(
    private medicoService: MedicoService,
    private padron: PadronService,
    private contexto: PacienteContextoService,
    private reservaService: ReservaService,
    private consultaExternaSrv: ConsultaExternaService,
    private interconsultaService: InterconsultaService,
    private toastService: ToastService,
    private alertController: AlertController,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.cargandoEspecialidades = false;
    });
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });
  }

  onEspecialidadChange(): void {
    this.nuevaBusqueda();
    this.cargarFichasHoy();
  }

  ionViewWillEnter(): void {
    if (this.especialidadId) this.cargarFichasHoy();
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  requiereSignosVitales(): boolean {
    return codigoEspecialidad(this.especialidades, this.reservaHoy?.rsr_especialidad_id ?? this.especialidadId) !== CODIGO_ESPECIALIDAD.ODONTOLOGIA;
  }

  /** Carga las fichas de hoy y hace visible si Recepción ya registró la llegada. */
  private cargarFichasHoy(): void {
    if (!this.especialidadId) {
      this.fichasHoy = [];
      return;
    }
    this.cargandoFichas = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId) &&
          r.rsr_fecha === this.fechaValidacion &&
          (r.rsr_estado === 'confirmada' || r.rsr_estado === 'atendida')
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (FichaHoy | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearFicha(r, p)),
            // Una persona que ya no está en el padrón no debe tumbar todo el listado.
            catchError(() => of(null))
          )))
      )
    ).subscribe({
      next: filas => {
        this.fichasHoy = filas.filter((f): f is FichaHoy => !!f);
        this.cargandoFichas = false;
      },
      error: () => {
        this.fichasHoy = [];
        this.cargandoFichas = false;
      }
    });
  }

  private mapearFicha(r: Reserva, p: Paciente): FichaHoy {
    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      estadoEtiqueta: this.estadoFicha(r),
      habilitada: r.rsr_estado === 'confirmada' && !r.rsr_fichaje_estado
    };
  }

  private estadoFicha(reserva: Reserva): string {
    const estados: Record<string, string> = {
      ESPERA_SIGNOS: 'Recibido en recepción · espera signos',
      ESPERA_CONSULTORIO: 'Recibido · espera consultorio',
      EN_CONSULTA: 'Atención en curso',
      FINALIZADA: 'Atención finalizada',
    };
    if (reserva.rsr_fichaje_estado) return estados[reserva.rsr_fichaje_estado] ?? 'Llegada registrada';
    return reserva.rsr_estado === 'atendida' ? 'Admisión registrada' : 'Pendiente de admisión';
  }

  /** Selecciona directamente una ficha del listado (equivalente a encontrarla por CI, sin tipear). */
  seleccionarFicha(item: FichaHoy): void {
    if (!item.habilitada) return;
    this.persona = item.paciente;
    this.reservaHoy = item.reserva;
  }

  /** Pide confirmación antes de admitir — cerrar una ficha es una acción irreversible desde esta pantalla. */
  async admitir(): Promise<void> {
    if (!this.reservaHoy || !this.persona) return;

    const alert = await this.alertController.create({
      header: 'Iniciar atención clínica',
      message: `¿Confirma el ingreso de ${this.persona.nombreCompleto} a consulta de ${this.nombreEspecialidad(this.especialidadId)} (${this.reservaHoy.rsr_hora})? La llegada se registra en Recepción.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Iniciar atención', role: 'confirm' }
      ]
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    this.ejecutarAdmision();
  }

  private ejecutarAdmision(): void {
    if (!this.reservaHoy || !this.persona) return;
    this.admitiendo = true;

    // La reserva apunta siempre a quien se atiende, sea titular o beneficiario:
    // el contexto recibe exactamente esa persona.
    const persona = this.persona;
    const reserva = this.reservaHoy;
    const codigo = codigoEspecialidad(this.especialidades, reserva.rsr_especialidad_id);

    this.reservaService.actualizarEstado(reserva.rsr_id, 'atendida').subscribe({
      next: () => {
        this.admitiendo = false;
        this.admitido = true;
        this.contexto.establecerDesdePaciente(persona, reserva.rsr_id, codigo);
        this.router.navigate([codigo !== CODIGO_ESPECIALIDAD.ODONTOLOGIA
          ? '/consulta-externa/signos-vitales'
          : '/consulta-externa/consulta']);
      },
      error: err => {
        this.admitiendo = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.');
      }
    });
  }

  nuevaBusqueda(): void {
    this.persona = null;
    this.reservaHoy = null;
    this.admitido = false;
  }

  private hoy(): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  }
}
