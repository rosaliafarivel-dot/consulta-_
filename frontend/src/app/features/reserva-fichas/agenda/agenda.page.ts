import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subject, Subscription, combineLatest, of, timer, EMPTY, catchError, switchMap, startWith, debounceTime } from 'rxjs';
import { FichajeService } from '../../fichaje/fichaje.service';
import { Reserva, MotivoInasistencia, OPCIONES_MOTIVO_INASISTENCIA } from '../../../core/models/reserva.model';
import { Medico, Especialidad } from '../../../core/models/medico.model';
import { ReservaService } from '../../../core/services/reserva.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PadronService } from '../../../core/services/padron.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-agenda',
  templateUrl: './agenda.page.html',
  styleUrls: ['./agenda.page.scss']
})
export class AgendaPage implements OnInit, OnDestroy {
  private readonly fichaje = inject(FichajeService);
  private actualizaciones?: Subscription;
  private listado?: Subscription;
  reservas: Reserva[] = [];
  filtradas: Reserva[] = [];
  readonly porPagina = 10;
  pagina = 1;

  get filasPagina(): Reserva[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtradas.slice(inicio, inicio + this.porPagina);
  }
  medicos: Medico[] = [];
  especialidades: Especialidad[] = [];
  cargando = true;

  vista: 'listado' | 'detalle' = 'listado';
  seleccionada: Reserva | null = null;
  terminoBusqueda = '';
  filtroEstado = 'todas';
  private readonly fechaLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });
  fechaFiltro: string = this.hoy();

  private readonly recargar = new Subject<void>();
  puedeRecibir = false;
  registrando: number | null = null;

  readonly estados = ['todas', 'pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];
  readonly opcionesMotivoInasistencia = OPCIONES_MOTIVO_INASISTENCIA;

  constructor(
    private reservaService: ReservaService,
    private medicoService: MedicoService,
    private padronService: PadronService,
    private pacienteContexto: PacienteContextoService,
    private router: Router,
    private route: ActivatedRoute,
    private alertController: AlertController,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    // Al volver desde el alta, la agenda se posiciona en la fecha de la reserva
    // recién creada; si no, arranca en hoy.
    const fecha = this.route.snapshot.queryParamMap.get('fecha');
    if (fecha) this.fechaFiltro = fecha;

    this.listado = combineLatest([
      this.recargar.pipe(
        startWith(undefined),
        debounceTime(80),
        switchMap(() => this.reservaService.reservasEnRango(this.fechaFiltro, this.fechaFiltro).pipe(
          catchError(err => {
            this.cargando = false;
            this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la agenda.');
            return EMPTY;
          })
        ))
      ),
      this.medicoService.listarMedicos(),
      this.medicoService.listarEspecialidades()
    ]).subscribe({ next: ([reservas, medicos, especialidades]) => {
      this.reservas = reservas.sort((a, b) => a.rsr_fecha.localeCompare(b.rsr_fecha));
      this.medicos = medicos;
      this.especialidades = especialidades;
      if (this.seleccionada) {
        this.seleccionada = this.reservas.find(r => r.rsr_id === this.seleccionada!.rsr_id) ?? null;
        if (!this.seleccionada) this.vista = 'listado';
      }
      this.aplicarFiltros();
      this.cargando = false;
    }, error: err => {
      this.cargando = false;
      this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la agenda.');
    } });
  }

  get enFichaje(): boolean {
    return this.router.url.startsWith('/fichaje/');
  }

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
    this.actualizaciones = this.fichaje.puedeRecibir().pipe(
      catchError(() => of(false)),
      switchMap(permitido => {
        this.puedeRecibir = permitido;
        return permitido ? this.fichaje.cambios('turnos') : timer(0, 30000);
      })
    ).subscribe(() => this.recargar.next());
  }

  ionViewDidLeave(): void {
    this.actualizaciones?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
    this.listado?.unsubscribe();
  }

  estadoVisible(reserva: Reserva): string {
    if (reserva.rsr_estado === 'confirmada') {
      if (reserva.rsr_fichaje_estado === 'ESPERA_SIGNOS') return 'Espera signos vitales';
      if (reserva.rsr_fichaje_estado === 'ESPERA_CONSULTORIO') return 'Espera consultorio';
      if (reserva.rsr_fichaje_estado === 'EN_CONSULTA') return 'En consulta';
      if (this.puedeRecibir && reserva.rsr_fecha === this.hoy()) return 'Por recibir';
    }
    return this.etiquetaEstado(reserva.rsr_estado);
  }

  filtrar(evento?: Event): void {
    this.pagina = 1;
    const t = evento
      ? (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? ''
      : this.terminoBusqueda.toLowerCase();
    this.terminoBusqueda = t;
    this.aplicarFiltros();
  }

  aplicarFiltros(): void {
    this.filtradas = this.reservas.filter(r => {
      const porFecha = !this.fechaFiltro || r.rsr_fecha === this.fechaFiltro;
      const porEstado = this.filtroEstado === 'todas' || r.rsr_estado === this.filtroEstado;
      const porBusqueda = !this.terminoBusqueda
        || (r.rsr_persona_nombre ?? '').toLowerCase().includes(this.terminoBusqueda)
        || (r.rsr_persona_documento ?? '').toLowerCase().includes(this.terminoBusqueda)
        || String(r.rsr_id) === this.terminoBusqueda.replace(/^#/, '')
        || this.nombreMedico(r.rsr_medico_id).toLowerCase().includes(this.terminoBusqueda);
      return porFecha && porEstado && porBusqueda;
    });
    this.pagina = Math.max(1, Math.min(this.pagina, Math.ceil(this.filtradas.length / this.porPagina)));
  }

  cambiarFecha(): void {
    if (!this.fechaFiltro) this.fechaFiltro = this.hoy();
    this.pagina = 1;
    this.cargando = true;
    this.reservas = [];
    this.filtradas = [];
    this.recargar.next();
  }

  hoy(): string {
    return this.fechaLocal.format(new Date());
  }

  admiteLlegada(r: Reserva): boolean {
    return this.puedeRecibir && r.rsr_estado === 'confirmada' && !r.rsr_fichaje_estado && r.rsr_fecha === this.hoy();
  }

  registrarLlegada(r: Reserva): void {
    if (this.registrando !== null || !this.admiteLlegada(r)) return;
    this.registrando = r.rsr_id;
    this.fichaje.registrarLlegada(r.rsr_id).subscribe({
      next: () => {
        this.registrando = null;
        this.recargar.next();
        this.reservaService.refrescar();
        const destino = r.rsr_modalidad === 'virtual' ? 'consultorio' : 'signos vitales';
        this.toastService.exito(`Ficha N.º ${r.rsr_id} en espera de ${destino}.`);
      },
      error: err => {
        this.registrando = null;
        this.recargar.next();
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la llegada.');
      }
    });
  }

  cambiarEstado(estado: string): void {
    if (this.vista === 'listado') {
      this.filtroEstado = estado;
      this.aplicarFiltros();
      return;
    }
    if (!this.seleccionada) return;
    this.reservaService.actualizarEstado(this.seleccionada.rsr_id, estado as Reserva['rsr_estado']).subscribe({
      next: () => this.recargar.next(),
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva')
    });
  }

  /** Pide el motivo antes de marcar la reserva seleccionada como no_asistio. */
  async marcarNoAsistio(): Promise<void> {
    if (!this.seleccionada) return;

    const alert = await this.alertController.create({
      header: 'Motivo de inasistencia',
      inputs: this.opcionesMotivoInasistencia.map((op, i) => ({
        type: 'radio',
        label: op.etiqueta,
        value: op.valor,
        checked: i === 0
      })),
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Confirmar', role: 'confirm' }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    const motivo = data?.values as MotivoInasistencia | undefined;
    this.reservaService.actualizarEstado(this.seleccionada.rsr_id, 'no_asistio', { motivoInasistencia: motivo }).subscribe({
      next: () => this.recargar.next(),
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la inasistencia')
    });
  }

  etiquetaMotivoInasistencia(motivo?: MotivoInasistencia | null): string {
    return this.opcionesMotivoInasistencia.find(op => op.valor === motivo)?.etiqueta ?? '—';
  }

  verDetalle(r: Reserva): void {
    this.seleccionada = r;
    this.vista = 'detalle';
  }

  pasarAConsultaExterna(r: Reserva): void {
    if (this.registrando !== null || r.rsr_estado !== 'confirmada') return;
    this.registrando = r.rsr_id;
    this.padronService.obtenerPaciente(r.rsr_persona_id).subscribe({
      next: paciente => {
        this.registrando = null;
        this.pacienteContexto.establecerDesdePaciente(
          paciente,
          r.rsr_id,
          codigoEspecialidad(this.especialidades, r.rsr_especialidad_id),
          r.rsr_fecha
        );
        this.toastService.exito(`Ficha N.º ${r.rsr_id} lista en Signos Vitales.`);
        void this.router.navigate(['/consulta-externa/signos-vitales']);
      },
      error: err => {
        this.registrando = null;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar el paciente para Consulta Externa.');
      }
    });
  }

  abrirNuevaReserva(): void {
    this.router.navigate([this.enFichaje ? '/fichaje/turnos/nueva' : '/reserva-fichas/nueva'], {
      queryParams: { volverA: 'agenda', fecha: this.fechaFiltro }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
  }

  nombreMedico(medicoId: number): string {
    const m = this.medicos.find(x => x.mdc_id === medicoId);
    return m ? `Dr. ${m.mdc_apellido_paterno}, ${m.mdc_nombre}` : '-';
  }

  nombreEspecialidad(espId: number): string {
    return this.especialidades.find(e => e.spc_id === espId)?.spc_nombre ?? '-';
  }

  colorEstado(estado: string): string {
    const mapa: Record<string, string> = {
      pendiente: 'warning',
      confirmada: 'primary',
      atendida: 'success',
      cancelada: 'danger',
      no_asistio: 'medium'
    };
    return mapa[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const mapa: Record<string, string> = {
      pendiente: 'Pendiente',
      confirmada: 'Confirmada',
      atendida: 'Atendida',
      cancelada: 'Cancelada',
      no_asistio: 'No asistió',
      todas: 'Todas'
    };
    return mapa[estado] ?? estado;
  }
}
