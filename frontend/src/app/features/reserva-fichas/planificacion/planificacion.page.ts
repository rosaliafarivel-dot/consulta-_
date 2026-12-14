import { Component, ElementRef, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { Especialidad, Medico, Consultorio, Establecimiento } from '../../../core/models/medico.model';
import { PlanificacionMedica, DisponibilidadPlanificacion } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { PlanificacionService, DatosPlanificacion } from '../../../core/services/planificacion.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AusenciaService } from '../../../core/services/ausencia.service';
import { Ausencia } from '../../../core/models/ausencia.model';
import { HttpErrorResponse } from '@angular/common/http';

const ERRORES_CONFLICTO: Record<string, string> = {
  medico_ausente: 'El médico tiene una ausencia registrada en esa fecha. Selecciona otro médico o fecha.',
  medico_con_solapamiento: 'El médico ya tiene un bloque en ese horario. Selecciona otro horario.',
  consultorio_con_solapamiento: 'El consultorio ya está ocupado en ese horario. Selecciona otro consultorio u horario.',
  cupos_por_debajo_de_ocupados: 'Hay citas reservadas y los cupos no pueden reducirse por debajo de los ocupados.'
};

@Component({
  standalone: false,
  selector: 'app-planificacion',
  templateUrl: './planificacion.page.html',
  styleUrls: ['./planificacion.page.scss']
})
export class PlanificacionPage implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private inicio?: Subscription;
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
  ausencias: Ausencia[] = [];
  errorRegistro = '';
  errorActualizacion = false;
  errorDisponibilidad = false;
  private consultaDisponibilidad?: Subscription;
  private listo = false;
  @ViewChild('avisoRegistro')
  set avisoRegistro(aviso: ElementRef<HTMLElement> | undefined) {
    aviso?.nativeElement.focus({ preventScroll: true });
    aviso?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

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
    private toastService: ToastService,
    private ausenciaService: AusenciaService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.consultarDisponibilidad();
  }

  ngOnDestroy(): void {
    this.inicio?.unsubscribe();
    this.consultaDisponibilidad?.unsubscribe();
  }

  ionViewWillEnter(): void {
    if (this.listo) {
      this.cargar();
      this.consultarDisponibilidad();
    }
  }

  cambiarSubvista(subvista: string | number | undefined): void {
    if (subvista !== 'bloques' && subvista !== 'disponibilidad') return;
    this.subvista = subvista;
    if (subvista === 'disponibilidad') this.consultarDisponibilidad();
  }

  consultarDisponibilidad(): void {
    this.consultaDisponibilidad?.unsubscribe();
    this.cargandoDisponibilidad = true;
    this.errorDisponibilidad = false;
    this.consultaDisponibilidad = this.planificacionService.disponibilidadPorFecha(this.fechaDisponibilidad).subscribe({
      next: bloques => {
        this.disponibilidadFecha = bloques;
        this.cargandoDisponibilidad = false;
      },
      error: () => {
        this.disponibilidadFecha = [];
        this.cargandoDisponibilidad = false;
        this.errorDisponibilidad = true;
      }
    });
  }

  cargar(): void {
    this.inicio?.unsubscribe();
    this.errorActualizacion = false;
    this.inicio = combineLatest([
      this.planificacionService.consultarPlanificaciones(),
      this.medicoService.listarEspecialidades(),
      this.medicoService.listarTodosMedicos(),
      this.medicoService.listarConsultorios(),
      this.medicoService.listarEstablecimientos(),
      this.ausenciaService.consultarAusencias()
    ]).subscribe({ next: ([planificaciones, especialidades, medicos, consultorios, establecimientos, ausencias]) => {
      this.planificaciones = planificaciones;
      this.especialidades = especialidades;
      this.medicos = medicos;
      this.consultorios = consultorios;
      this.establecimientos = establecimientos;
      this.ausencias = ausencias;
      this.aplicarBusqueda();
      if (!this.form.establecimientoId) {
        this.form.establecimientoId = this.authService.obtenerEstablecimientoOperacion()?.stb_id ?? 0;
      }
      if (this.seleccionada) {
        this.seleccionada = planificaciones.find(p => p.pln_id === this.seleccionada!.pln_id) ?? this.seleccionada;
      }
      this.cargando = false;
      this.listo = true;
    }, error: () => {
      this.cargando = false;
      this.errorActualizacion = true;
    } });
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
    const ids = this.idsEspecialidadSeleccionada();
    this.medicosFiltrados = this.medicos.filter(m =>
      m.mdc_estado === 'activo' && ids.includes(m.mdc_especialidad_id) && (m.mdc_sede_id ?? m.mdc_establecimiento_id) === this.form.establecimientoId
    );
    this.consultoriosFiltrados = [];
    const especialidad = this.especialidades.find(e => e.spc_id === this.form.especialidadId);
    if (especialidad) {
      this.form.duracionCitaMinutos = especialidad.spc_duracion_consulta;
      this.form.cuposPresenciales = especialidad.spc_fichas_presenciales;
      this.form.cuposVirtuales = especialidad.spc_fichas_virtuales;
    }
  }

  private claveEspecialidad(e: Especialidad): string {
    return e.spc_nombre.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  get especialidadesFormulario(): Especialidad[] {
    const unicas = new Map<string, Especialidad>();
    for (const e of this.especialidades.filter(e => e.spc_activa)) {
      const clave = this.claveEspecialidad(e);
      const tieneMedico = this.medicos.some(m => m.mdc_estado === 'activo' && m.mdc_especialidad_id === e.spc_id && (m.mdc_sede_id ?? m.mdc_establecimiento_id) === this.form.establecimientoId);
      if (!unicas.has(clave) || tieneMedico) unicas.set(clave, e);
    }
    return Array.from(unicas.values());
  }

  private idsEspecialidadSeleccionada(): number[] {
    const elegida = this.especialidades.find(e => e.spc_id === this.form.especialidadId);
    return elegida ? this.especialidades.filter(e => e.spc_activa && this.claveEspecialidad(e) === this.claveEspecialidad(elegida)).map(e => e.spc_id) : [];
  }

  onEstablecimientoChange(): void {
    this.form.especialidadId = 0;
    this.onEspecialidadChange();
  }

  onMedicoChange(): void {
    this.form.consultorioId = 0;
    const medico = this.medicosFiltrados.find(m => m.mdc_id === this.form.medicoId);
    this.consultoriosFiltrados = this.consultorios.filter(c => c.cns_activo && c.cns_especialidad_id === medico?.mdc_especialidad_id && (c.cns_sede_id ?? c.cns_establecimiento_id) === this.form.establecimientoId);
    const especialidad = this.especialidades.find(e => e.spc_id === medico?.mdc_especialidad_id);
    if (especialidad) {
      this.form.duracionCitaMinutos = especialidad.spc_duracion_consulta;
      this.form.cuposPresenciales = especialidad.spc_fichas_presenciales;
      this.form.cuposVirtuales = especialidad.spc_fichas_virtuales;
    }
  }

  ausenciaMedico(id: number): Ausencia | undefined {
    return this.ausencias.find(a => a.aus_medico_id === id &&
      a.aus_fecha_desde <= this.form.fecha && a.aus_fecha_hasta >= this.form.fecha);
  }

  verDetalle(p: PlanificacionMedica): void {
    this.errorRegistro = '';
    this.seleccionada = p;
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.errorRegistro = '';
    this.form = {
      establecimientoId: this.authService.obtenerEstablecimientoOperacion()?.stb_id ?? 0,
      especialidadId: 0, consultorioId: 0, medicoId: 0, fecha: this.hoy(),
      horaInicio: '08:00', horaFin: '12:00', duracionCitaMinutos: 30, cuposPresenciales: 0, cuposVirtuales: 0
    };
    this.medicosFiltrados = [];
    this.consultoriosFiltrados = [];
    this.guardado = false;
    this.vista = 'nuevo';
  }

  formValido(): boolean {
    return !!(this.form.establecimientoId && this.form.especialidadId && this.form.consultorioId && this.form.medicoId && this.form.fecha &&
      this.form.horaInicio && this.form.horaFin && this.form.duracionCitaMinutos > 0 &&
      this.form.horaInicio < this.form.horaFin && !this.ausenciaMedico(this.form.medicoId) &&
      (this.form.cuposPresenciales > 0 || this.form.cuposVirtuales > 0));
  }

  guardar(): void {
    if (this.guardando) return;
    this.errorRegistro = '';
    if (this.ausenciaMedico(this.form.medicoId)) {
      this.errorRegistro = ERRORES_CONFLICTO['medico_ausente'];
      return;
    }
    if (!this.formValido()) {
      this.errorRegistro = 'Completa los campos obligatorios y revisa que la hora final sea posterior a la inicial.';
      return;
    }
    this.guardando = true;
    const medico = this.medicosFiltrados.find(m => m.mdc_id === this.form.medicoId);
    if (!medico || !this.consultoriosFiltrados.some(c => c.cns_id === this.form.consultorioId)) {
      this.guardando = false;
      this.errorRegistro = 'Seleccione un médico y consultorio válidos para esta especialidad.';
      return;
    }
    const datos: DatosPlanificacion = { ...this.form, especialidadId: medico.mdc_especialidad_id };
    this.planificacionService.crear(datos).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
        this.consultarDisponibilidad();
        this.toastService.exito('Bloque planificado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.errorRegistro = this.mensajeError(err);
        if (err.status === 409) {
          this.cargar();
          this.consultarDisponibilidad();
        }
      }
    });
  }

  cambiarEstado(estado: 'activo' | 'suspendido'): void {
    if (!this.seleccionada || this.guardando) return;
    this.errorRegistro = '';
    this.guardando = true;
    this.planificacionService.cambiarEstado(this.seleccionada.pln_id, estado).subscribe({
      next: actualizada => {
        this.guardando = false;
        this.seleccionada = actualizada;
        this.cargar();
        this.consultarDisponibilidad();
        this.toastService.exito(estado === 'activo' ? 'Bloque activado' : 'Bloque suspendido');
      },
      error: err => {
        this.guardando = false;
        this.errorRegistro = this.mensajeError(err);
        if (err.status === 409) {
          this.cargar();
          this.consultarDisponibilidad();
        }
      }
    });
  }

  volver(): void {
    this.errorRegistro = '';
    this.vista = 'listado';
    this.seleccionada = null;
    this.guardado = false;
  }

  get enFichaje(): boolean {
    return this.router.url.startsWith('/fichaje/');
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

  private mensajeError(error: HttpErrorResponse): string {
    const respuesta = error.error;
    const mensaje = respuesta?.error?.message ?? respuesta?.message;
    if (typeof mensaje === 'string' && mensaje.trim()) return mensaje;
    const conocido = ERRORES_CONFLICTO[respuesta?.error?.code ?? respuesta?.code];
    if (conocido) return conocido;
    if (error.status === 409) {
      return 'No se pudo guardar por un conflicto. Revisa las ausencias y los bloques del médico y del consultorio para esa fecha.';
    }
    return error.status === 0 ? 'No se pudo conectar con el servidor. Revisa la conexión e inténtalo de nuevo.'
      : 'No se pudo guardar la planificación. Inténtalo de nuevo.';
  }
}
