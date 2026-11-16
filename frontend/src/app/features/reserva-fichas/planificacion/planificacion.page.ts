import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Especialidad, Medico, Consultorio, Establecimiento } from '../../../core/models/medico.model';
import { PlanificacionMedica, DisponibilidadPlanificacion } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { PlanificacionService, DatosPlanificacion } from '../../../core/services/planificacion.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-planificacion',
  templateUrl: './planificacion.page.html',
  styleUrls: ['./planificacion.page.scss']
})
export class PlanificacionPage implements OnInit {
  planificaciones: PlanificacionMedica[] = [];
  filtradas: PlanificacionMedica[] = [];
  especialidades: Especialidad[] = [];
  medicos: Medico[] = [];
  consultorios: Consultorio[] = [];
  establecimientos: Establecimiento[] = [];
  medicosFiltrados: Medico[] = [];
  consultoriosFiltrados: Consultorio[] = [];
  terminoBusqueda = '';
  readonly porPagina = 10;
  pagina = 1;
  @ViewChild('tablaBloques') private tablaBloques?: ElementRef<HTMLDivElement>;
  cargando = true;
  guardando = false;

  /** Sub-vista dentro de "listado": bloques (CRUD tal cual) o disponibilidad real por fecha. */
  subvista: 'bloques' | 'disponibilidad' = 'bloques';
  fechaDisponibilidad: string = this.hoy();
  disponibilidadFecha: DisponibilidadPlanificacion[] = [];
  cargandoDisponibilidad = false;

  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionada: PlanificacionMedica | null = null;
  guardado = false;

  form = {
    establecimientoId: 0,
    especialidadId: 0,
    consultorioId: 0,
    medicoId: 0,
    fecha: this.hoy(),
    horaInicio: '08:00',
    horaFin: '12:00',
    duracionCitaMinutos: 30,
    cuposPresenciales: 0,
    cuposVirtuales: 0
  };

  constructor(
    private medicoService: MedicoService,
    private planificacionService: PlanificacionService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.consultarDisponibilidad();
  }

  cambiarSubvista(subvista: string | number | undefined): void {
    if (subvista !== 'bloques' && subvista !== 'disponibilidad') return;
    this.subvista = subvista;
    if (subvista === 'disponibilidad') this.consultarDisponibilidad();
  }

  consultarDisponibilidad(): void {
    this.cargandoDisponibilidad = true;
    this.planificacionService.disponibilidadPorFecha(this.fechaDisponibilidad).subscribe({
      next: bloques => {
        this.disponibilidadFecha = bloques;
        this.cargandoDisponibilidad = false;
      },
      error: () => (this.cargandoDisponibilidad = false)
    });
  }

  private cargar(): void {
    combineLatest([
      this.planificacionService.listarPlanificaciones(),
      this.medicoService.listarEspecialidades(),
      this.medicoService.listarTodosMedicos(),
      this.medicoService.listarConsultorios(),
      this.medicoService.listarEstablecimientos()
    ]).subscribe(([planificaciones, especialidades, medicos, consultorios, establecimientos]) => {
      this.planificaciones = planificaciones;
      this.especialidades = especialidades;
      this.medicos = medicos;
      this.consultorios = consultorios;
      this.establecimientos = establecimientos;
      this.aplicarBusqueda();
      this.form.establecimientoId = this.authService.obtenerUsuarioActual()?.srs_establecimiento_id ?? establecimientos[0]?.stb_id ?? 0;
      this.cargando = false;
    });
  }

  get bloquesEnPagina(): PlanificacionMedica[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtradas.slice(inicio, inicio + this.porPagina);
  }

  filtrar(termino: string): void {
    this.terminoBusqueda = termino;
    this.cambiarPagina(1);
    this.aplicarBusqueda();
  }

  cambiarPagina(pagina: number): void {
    this.pagina = pagina;
    if (this.tablaBloques) this.tablaBloques.nativeElement.scrollTop = 0;
  }

  private aplicarBusqueda(): void {
    const t = this.terminoBusqueda.trim().toLowerCase();
    this.filtradas = this.planificaciones.filter(p =>
      this.nombreMedico(p.pln_medico_id).toLowerCase().includes(t) ||
      this.nombreEspecialidad(p.pln_especialidad_id).toLowerCase().includes(t) ||
      p.pln_fecha.includes(t) ||
      p.pln_fecha.slice(0, 10).split('-').reverse().join('/').includes(t)
    );
    this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtradas.length / this.porPagina)));
  }

  onEspecialidadChange(): void {
    this.form.medicoId = 0;
    this.form.consultorioId = 0;
    this.medicosFiltrados = this.medicos.filter(m =>
      m.mdc_especialidad_id === this.form.especialidadId && m.mdc_establecimiento_id === this.form.establecimientoId
    );
    this.consultoriosFiltrados = this.consultorios.filter(c => c.cns_especialidad_id === this.form.especialidadId);
    const especialidad = this.especialidades.find(e => e.spc_id === this.form.especialidadId);
    if (especialidad) {
      this.form.duracionCitaMinutos = especialidad.spc_duracion_consulta;
      this.form.cuposPresenciales = especialidad.spc_fichas_presenciales;
      this.form.cuposVirtuales = especialidad.spc_fichas_virtuales;
    }
  }

  verDetalle(p: PlanificacionMedica): void {
    this.seleccionada = p;
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = {
      establecimientoId: this.authService.obtenerUsuarioActual()?.srs_establecimiento_id ?? this.establecimientos[0]?.stb_id ?? 0,
      especialidadId: 0, consultorioId: 0, medicoId: 0, fecha: this.hoy(),
      horaInicio: '08:00', horaFin: '12:00', duracionCitaMinutos: 30, cuposPresenciales: 0, cuposVirtuales: 0
    };
    this.medicosFiltrados = [];
    this.consultoriosFiltrados = [];
    this.guardado = false;
    this.vista = 'nuevo';
  }

  formValido(): boolean {
    return !!(this.form.especialidadId && this.form.consultorioId && this.form.medicoId && this.form.fecha &&
      this.form.horaInicio && this.form.horaFin && this.form.duracionCitaMinutos > 0 &&
      (this.form.cuposPresenciales > 0 || this.form.cuposVirtuales > 0));
  }

  guardar(): void {
    if (!this.formValido()) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    this.guardando = true;
    const datos: DatosPlanificacion = { ...this.form };
    this.planificacionService.crear(datos).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Bloque planificado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la planificación');
      }
    });
  }

  cambiarEstado(estado: 'activo' | 'suspendido'): void {
    if (!this.seleccionada) return;
    this.planificacionService.cambiarEstado(this.seleccionada.pln_id, estado).subscribe({
      next: actualizada => {
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito(estado === 'activo' ? 'Bloque activado' : 'Bloque suspendido');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo cambiar el estado')
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
    this.guardado = false;
  }

  nombreMedico(id: number): string {
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `Dr. ${m.mdc_apellido_paterno}, ${m.mdc_nombre}` : '-';
  }

  nombreEspecialidad(id: number): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '-';
  }

  nombreConsultorio(id: number): string {
    return this.consultorios.find(c => c.cns_id === id)?.cns_nombre ?? '-';
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }
}
