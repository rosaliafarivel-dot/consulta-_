import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { combineLatest } from 'rxjs';
import { Reserva, MotivoInasistencia, OPCIONES_MOTIVO_INASISTENCIA } from '../../../core/models/reserva.model';
import { Medico, Especialidad } from '../../../core/models/medico.model';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-agenda',
  templateUrl: './agenda.page.html',
  styleUrls: ['./agenda.page.scss']
})
export class AgendaPage implements OnInit {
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
  fechaFiltro: string = this.hoy();

  /** Pacientes ya resueltos por id, para no repetir la consulta por fila. */
  private readonly pacientes = new Map<number, Paciente>();

  readonly estados = ['todas', 'pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];
  readonly opcionesMotivoInasistencia = OPCIONES_MOTIVO_INASISTENCIA;

  constructor(
    private reservaService: ReservaService,
    private medicoService: MedicoService,
    private padron: PadronService,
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

    combineLatest([
      this.reservaService.listarReservas(),
      this.medicoService.listarMedicos(),
      this.medicoService.listarEspecialidades()
    ]).subscribe(([reservas, medicos, especialidades]) => {
      this.reservas = reservas.sort((a, b) => a.rsr_fecha.localeCompare(b.rsr_fecha));
      this.medicos = medicos;
      this.especialidades = especialidades;
      // Refresca la selección con la copia actualizada tras un cambio de estado,
      // para que el detalle abierto no quede mostrando datos obsoletos.
      if (this.seleccionada) {
        this.seleccionada = this.reservas.find(r => r.rsr_id === this.seleccionada!.rsr_id) ?? this.seleccionada;
      }
      this.aplicarFiltros();
      this.cargando = false;
    });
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
        || this.nombrePaciente(r.rsr_persona_id).toLowerCase().includes(this.terminoBusqueda)
        || this.documentoPaciente(r.rsr_persona_id).includes(this.terminoBusqueda)
        || this.nombreMedico(r.rsr_medico_id).toLowerCase().includes(this.terminoBusqueda);
      return porFecha && porEstado && porBusqueda;
    });
    this.resolverPacientes();
  }

  /**
   * La reserva sólo guarda el id de la persona; la agenda mostraba ese número
   * crudo en la columna del asegurado. Se resuelven los nombres de las filas
   * visibles y se cachean.
   */
  private resolverPacientes(): void {
    const pendientes = [...new Set(this.filtradas.map(r => r.rsr_persona_id))]
      .filter(id => !this.pacientes.has(id));

    pendientes.forEach(id => {
      this.padron.obtenerPaciente(id).subscribe({
        next: p => this.pacientes.set(id, p),
        // Si la persona ya no existe, la fila conserva el id como referencia.
        error: () => undefined
      });
    });
  }

  nombrePaciente(personaId: number): string {
    return this.pacientes.get(personaId)?.nombreCompleto ?? `#${personaId}`;
  }

  documentoPaciente(personaId: number): string {
    return this.pacientes.get(personaId)?.numeroDocumento ?? '—';
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  cambiarEstado(estado: string): void {
    if (this.vista === 'listado') {
      this.filtroEstado = estado;
      this.aplicarFiltros();
      return;
    }
    if (!this.seleccionada) return;
    this.reservaService.actualizarEstado(this.seleccionada.rsr_id, estado as Reserva['rsr_estado']).subscribe({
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

  abrirNuevaReserva(): void {
    // Se avisa de dónde viene para poder devolver al usuario a la agenda, en la
    // fecha de la cita, en vez de dejarlo en otra sección del módulo.
    this.router.navigate(['/reserva-fichas/nueva'], {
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
