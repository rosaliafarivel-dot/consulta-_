import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { combineLatest } from 'rxjs';
import { Especialidad, Medico } from '../../../core/models/medico.model';
import {
  DisponibilidadPlanificacion, MotivoInasistencia, OPCIONES_MOTIVO_INASISTENCIA, Reserva,
} from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { PlanificacionService } from '../../../core/services/planificacion.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  agruparPorDia, celdasMes, CeldaMes, citasDeHora, colorEstado, desplazar, diasDeSemana, esReprogramable,
  etiquetaEstado, etiquetaHora, filasHorarias, filtrarCitas, FiltrosCalendario, hoyIso, limitar, rangoVisible,
  SIN_FILTROS, tituloPeriodo, VistaCalendario, DIAS_SEMANA,
} from './calendario.util';

/** Citas que caben en una celda del mes antes de pasar al "+N más". */
const CITAS_POR_CELDA = 3;

@Component({
  standalone: false,
  selector: 'app-calendario',
  templateUrl: './calendario.page.html',
  styleUrls: ['./calendario.page.scss']
})
export class CalendarioPage implements OnInit {
  readonly estados = ['todas', 'pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];
  readonly encabezadoSemana = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

  vista: VistaCalendario = 'mes';
  /** Cualquier día del período que se muestra. */
  ancla = hoyIso();

  medicos: Medico[] = [];
  especialidades: Especialidad[] = [];
  filtros: FiltrosCalendario = { ...SIN_FILTROS };

  cargando = true;
  error = false;
  private reservas: Reserva[] = [];

  // Derivados de (reservas + filtros + vista); se recalculan en `armar()`.
  semanasMes: CeldaMes[][] = [];
  diasVista: string[] = [];
  porDia = new Map<string, Reserva[]>();
  filas: number[] = [];
  titulo = '';
  totalVisible = 0;

  /** "+N más": día cuyas citas están desplegadas. */
  diaDesplegado: string | null = null;
  seleccionada: Reserva | null = null;

  // Reprogramación
  reprogramando = false;
  fechaNueva = '';
  bloquesNuevos: DisponibilidadPlanificacion[] = [];
  buscandoBloques = false;
  elegido: { bloque: DisponibilidadPlanificacion; hora: string } | null = null;
  guardando = false;

  constructor(
    private reservaService: ReservaService,
    private medicoService: MedicoService,
    private planificacionService: PlanificacionService,
    private alertController: AlertController,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([this.medicoService.listarMedicos(), this.medicoService.listarEspecialidades()])
      .subscribe(([medicos, especialidades]) => {
        this.medicos = medicos;
        this.especialidades = especialidades;
        this.armar();
      });
    this.cargar();
  }

  // ── Datos ──────────────────────────────────────────────────────────

  /** Pide al backend solo el rango que la vista necesita. */
  cargar(): void {
    const { desde, hasta } = rangoVisible(this.vista, this.ancla);
    this.cargando = true;
    this.error = false;
    this.reservaService.reservasEnRango(desde, hasta).subscribe({
      next: reservas => {
        this.reservas = reservas;
        this.cargando = false;
        // Si había una cita abierta, se refresca con su copia nueva (o se cierra si ya no está en el rango).
        if (this.seleccionada) {
          this.seleccionada = reservas.find(r => r.rsr_id === this.seleccionada!.rsr_id) ?? null;
        }
        this.armar();
      },
      error: () => { this.cargando = false; this.error = true; }
    });
  }

  /** Recalcula lo que se dibuja; no toca la red. */
  armar(): void {
    this.titulo = tituloPeriodo(this.vista, this.ancla);
    const visibles = filtrarCitas(this.reservas, this.filtros, id => this.nombreMedico(id));
    this.totalVisible = visibles.length;
    this.porDia = agruparPorDia(visibles);
    this.semanasMes = this.vista === 'mes' ? celdasMes(this.ancla) : [];
    this.diasVista = this.vista === 'semana' ? diasDeSemana(this.ancla) : this.vista === 'dia' ? [this.ancla] : [];
    this.filas = this.vista === 'mes' ? [] : filasHorarias(visibles);
  }

  // ── Navegación ─────────────────────────────────────────────────────

  cambiarVista(vista: VistaCalendario): void {
    if (vista === this.vista) return;
    this.vista = vista;
    this.diaDesplegado = null;
    this.cargar();
  }

  mover(sentido: 1 | -1): void {
    this.ancla = desplazar(this.vista, this.ancla, sentido);
    this.diaDesplegado = null;
    this.cargar();
  }

  irAHoy(): void {
    this.ancla = hoyIso();
    this.diaDesplegado = null;
    this.cargar();
  }

  /** Clic en el número de un día del mes: abre ese día. */
  abrirDia(iso: string): void {
    this.ancla = iso;
    this.vista = 'dia';
    this.diaDesplegado = null;
    this.cargar();
  }

  filtrar(): void {
    this.armar();
  }

  limpiarFiltros(): void {
    this.filtros = { ...SIN_FILTROS };
    this.armar();
  }

  get hayFiltros(): boolean {
    const f = this.filtros;
    return f.medicoId !== null || f.especialidadId !== null || f.estado !== 'todas' || f.texto.trim() !== '';
  }

  // ── Celdas ─────────────────────────────────────────────────────────

  citasDe(iso: string): Reserva[] {
    return this.porDia.get(iso) ?? [];
  }

  recorte(iso: string): { visibles: Reserva[]; ocultas: number } {
    return limitar(this.citasDe(iso), CITAS_POR_CELDA);
  }

  citasEnHora(iso: string, hora: number): Reserva[] {
    return citasDeHora(this.porDia.get(iso), hora);
  }

  etiquetaDia(iso: string): string {
    const [a, m, d] = iso.split('-').map(Number);
    return `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()].slice(0, 3)} ${d}`;
  }

  tituloDiaDesplegado(): string {
    return this.diaDesplegado ? tituloPeriodo('dia', this.diaDesplegado) : '';
  }

  readonly etiquetaHora = etiquetaHora;
  readonly colorEstado = colorEstado;
  readonly etiquetaEstado = etiquetaEstado;
  readonly esReprogramable = esReprogramable;

  nombreMedico(medicoId: number): string {
    const m = this.medicos.find(x => x.mdc_id === medicoId);
    return m ? `Dr. ${m.mdc_apellido_paterno}, ${m.mdc_nombre}` : '';
  }

  nombreEspecialidad(especialidadId: number): string {
    return this.especialidades.find(e => e.spc_id === especialidadId)?.spc_nombre ?? '';
  }

  nombrePaciente(r: Reserva): string {
    return r.rsr_persona_nombre || `Persona #${r.rsr_persona_id}`;
  }

  // ── Detalle y estados ──────────────────────────────────────────────

  abrir(r: Reserva): void {
    this.diaDesplegado = null;
    this.seleccionada = r;
  }

  cerrarDetalle(): void {
    this.seleccionada = null;
    this.reprogramando = false;
  }

  cambiarEstado(estado: Reserva['rsr_estado']): void {
    if (!this.seleccionada) return;
    this.reservaService.actualizarEstado(this.seleccionada.rsr_id, estado).subscribe({
      next: () => this.cargar(),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la cita')
    });
  }

  async marcarNoAsistio(): Promise<void> {
    if (!this.seleccionada) return;
    const id = this.seleccionada.rsr_id;
    const alerta = await this.alertController.create({
      header: 'Motivo de inasistencia',
      inputs: OPCIONES_MOTIVO_INASISTENCIA.map((o, i) => ({
        type: 'radio' as const, label: o.etiqueta, value: o.valor, checked: i === 0
      })),
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: (motivo: MotivoInasistencia) => {
            this.reservaService.actualizarEstado(id, 'no_asistio', { motivoInasistencia: motivo }).subscribe({
              next: () => this.cargar(),
              error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar la inasistencia')
            });
          }
        }
      ]
    });
    await alerta.present();
  }

  // ── Reprogramar ────────────────────────────────────────────────────

  iniciarReprogramacion(): void {
    if (!this.seleccionada) return;
    this.reprogramando = true;
    this.fechaNueva = this.seleccionada.rsr_fecha;
    this.elegido = null;
    this.buscarBloques();
  }

  cancelarReprogramacion(): void {
    this.reprogramando = false;
    this.elegido = null;
    this.bloquesNuevos = [];
  }

  /** Bloques con horas libres para la fecha elegida (todas las especialidades). */
  buscarBloques(): void {
    if (!this.fechaNueva) return;
    this.elegido = null;
    this.buscandoBloques = true;
    this.planificacionService.disponibilidadPorFecha(this.fechaNueva).subscribe({
      next: bloques => { this.bloquesNuevos = bloques; this.buscandoBloques = false; },
      error: () => { this.bloquesNuevos = []; this.buscandoBloques = false; this.toast.error('No se pudo consultar la disponibilidad'); }
    });
  }

  /** Cupos libres de la modalidad de la cita que se mueve. */
  cuposDisponibles(b: DisponibilidadPlanificacion): number {
    return this.seleccionada?.rsr_modalidad === 'virtual'
      ? b.pln_cupos_virtuales_disponibles
      : b.pln_cupos_presenciales_disponibles;
  }

  /** La hora donde ya está la cita no es un destino válido. */
  esHoraActual(b: DisponibilidadPlanificacion, hora: string): boolean {
    const r = this.seleccionada;
    return !!r && r.rsr_planificacion_id === b.pln_id && r.rsr_hora === hora;
  }

  horaDeshabilitada(b: DisponibilidadPlanificacion, hora: string): boolean {
    if (b.pln_horas_ocupadas.includes(hora) || this.esHoraActual(b, hora)) return true;
    // Dentro del mismo bloque no se consume otro cupo; en uno distinto sí.
    const mismoBloque = this.seleccionada?.rsr_planificacion_id === b.pln_id;
    return !mismoBloque && this.cuposDisponibles(b) <= 0;
  }

  elegirHora(b: DisponibilidadPlanificacion, hora: string): void {
    if (this.horaDeshabilitada(b, hora)) return;
    this.elegido = { bloque: b, hora };
  }

  confirmarReprogramacion(): void {
    if (!this.seleccionada || !this.elegido || this.guardando) return;
    this.guardando = true;
    const { bloque, hora } = this.elegido;
    this.reservaService.reprogramar(this.seleccionada.rsr_id, bloque.pln_id, hora).subscribe({
      next: movida => {
        this.guardando = false;
        this.toast.exito('Cita reprogramada');
        this.reprogramando = false;
        this.elegido = null;
        // Si la nueva fecha cae fuera del período que se ve, se va a ella para que el cambio se note.
        this.ancla = movida.rsr_fecha;
        this.seleccionada = null;
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toast.error(err?.error?.error?.message ?? 'No se pudo reprogramar la cita');
        // El cupo o la hora pudieron cambiar mientras se elegía: se vuelve a consultar.
        this.buscarBloques();
      }
    });
  }
}
