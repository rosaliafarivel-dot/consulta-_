import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Diagnostico } from '../../../core/models/clinico.model';
import { Prescripcion } from '../../../core/models/farmacia.model';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { ClinicoService, NotaConsulta } from '../../../core/services/clinico.service';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { LaboratorioService, SolicitudLab } from '../../../core/services/laboratorio.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { PushNotificationService } from '../../../shared/services/push-notification.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { ConsultaExternaService, EstadoAfiliadoConsulta } from '../../../core/services/consulta-externa.service';
import { FichaEspecialidadService } from '../../../core/services/ficha-especialidad.service';
import { esMedicinaGeneralEsp } from '../../../core/utils/derivaciones-consulta.util';
import {
  DatosFicha, FichaGinecologica, FichaObstetrica, FichaOdontologica,
  FichaOftalmologica, FichaPediatrica,
} from '../../../core/models/ficha-especialidad.model';
import { MedicionAntropometrica, TablasOms } from '../../../shared/components/ficha-pediatrica/ficha-pediatrica.component';
import { DataService } from '../../../core/services/data.service';
import { VacunacionService } from '../../../core/services/vacunacion.service';
import { calcularImc, edadEnMeses, FilaLms } from '../../../core/utils/antropometria.util';
import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';

/** Fila del listado de pacientes admitidos hoy (pendiente, en atención o ya atendido). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  numeroFicha: string;
  matricula: string;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
  consultorioNombre: string;
  signosRegistrados: boolean;
  consultaRegistrada: boolean;
  estadoConsulta: 'PENDIENTE' | 'EN_ATENCION' | 'ATENDIDA';
  estadoConsultaEtiqueta: string;
  estadoConsultaColor: 'warning' | 'primary' | 'success';
}

@Component({
  standalone: false,
  selector: 'app-consulta',
  templateUrl: './consulta.page.html',
  styleUrls: ['./consulta.page.scss']
})
export class ConsultaPage implements OnInit {
  diagnosticos: Diagnostico[] = [];
  cargando = true;
  guardando = false;
  guardado = false;
  ultimaNotaGuardada: (NotaConsulta & { id: number; fecha: string }) | null = null;

  procesandoVoz = false;
  camposFaltantes: string[] = [];
  private avisoFaltantesEnviado = false;

  paciente: PacienteContexto | null = null;
  estadoAfiliado: EstadoAfiliadoConsulta | null = null;
  signosVitalesActuales: (NotaConsulta & { id: number; fecha: string }) | null = null;
  cargandoSignosVitales = false;
  historialNotas: (NotaConsulta & { id: number; fecha: string })[] = [];
  historialPrescripciones: Prescripcion[] = [];
  historialLaboratorios: SolicitudLab[] = [];
  cargandoHistorial = false;
  mostrarDetalleHistorial = false;
  busquedaCie10 = '';
  atencionEspecialidadId: number | null = null;

  /** El módulo siempre arranca en el listado de admitidos de hoy, salvo que ya venga un paciente en contexto. */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | 'TODAS' = 'TODAS';
  cargandoEspecialidades = true;
  fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();
  private catalogosCargados = false;
  private pacienteContextoClave: string | null = null;
  private readonly recargarLista$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Ficha específica de la especialidad de la atención. Se edita sólo en memoria
   * y se persiste recién al guardar la nota: crearla al abrir dejaría registros
   * huérfanos si el médico cancela.
   */
  readonly codigos = CODIGO_ESPECIALIDAD;
  codigoEspecialidad: string | null = null;
  fichaDatos: DatosFicha = {};
  private fichaInicial = '{}';

  /** Datos que la ficha necesita pero no edita; los resuelve la página. */
  controlesObstetricos: FichaObstetrica[] = [];
  medicionesPediatricas: MedicionAntropometrica[] = [];
  tablasOms: TablasOms | null = null;
  responsablePediatrico: { nombre: string; parentesco: string } | null = null;
  inmunizaciones: { vacuna: string; aplicadas: number; requeridas: number }[] | null = null;

  form = {
    subjetivo: '',
    objetivo: '',
    analisis: '',
    plan: '',
    diagnosticoId: null as number | null,
    diagnosticoTipo: 'definitivo' as 'definitivo' | 'presuntivo',
    indicaciones: ''
  };

  constructor(
    private clinicoService: ClinicoService,
    private deepseekService: DeepseekService,
    private toastService: ToastService,
    private confirm: ConfirmService,
    private pushNotificationService: PushNotificationService,
    private pacienteContexto: PacienteContextoService,
    private reservaService: ReservaService,
    private padron: PadronService,
    private medicoService: MedicoService,
    private fichas: FichaEspecialidadService,
    private datos: DataService,
    private vacunacion: VacunacionService,
    private consultaExternaSrv: ConsultaExternaService,
    private prescripcionService: PrescripcionService,
    private labService: LaboratorioService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.clinicoService.listarDiagnosticos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(lista => {
      this.diagnosticos = lista;
      this.cargando = false;
    });

    this.recargarLista$.pipe(
      switchMap(() => {
        const fecha = /^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion) ? this.fechaValidacion : this.hoy();
        this.cargandoPacientes = true;
        return this.reservaService.reservasEnRango(fecha, fecha, { estado: 'confirmada,atendida' }).pipe(
          map(reservas => reservas
            .filter(r =>
              this.especialidadId === 'TODAS' ||
              mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId)
            )
            .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
          ),
          switchMap(reservas => {
            if (reservas.length === 0) return of([] as PacienteAtendido[]);
            const reservaIds = reservas.map(r => r.rsr_id);
            return forkJoin({
              pacientes: forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
                catchError(() => of(null))
              ))),
              notas: this.clinicoService.listarNotasConsulta({ reservaIds }).pipe(catchError(() => of([])))
            }).pipe(
              map(({ pacientes, notas }) => {
                const notasPorReserva = new Map<number, typeof notas>();
                for (const n of notas) {
                  if (n.reservaId == null) continue;
                  const arr = notasPorReserva.get(n.reservaId) ?? [];
                  arr.push(n);
                  notasPorReserva.set(n.reservaId, arr);
                }
                return reservas
                  .map((r, idx) => {
                    const p = pacientes[idx];
                    if (!p) return null;
                    return this.mapearPaciente(r, p, notasPorReserva.get(r.rsr_id) ?? []);
                  })
                  .filter((f): f is PacienteAtendido => !!f);
              })
            );
          }),
          catchError(() => of([] as PacienteAtendido[]))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(filas => {
      this.pacientesAtendidos = filas;
      this.cargandoPacientes = false;
    });

    this.sincronizarVistaInicial();
  }

  ionViewWillEnter(): void {
    this.sincronizarVistaInicial();
  }

  private sincronizarVistaInicial(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    const claveActual = this.paciente
      ? `${this.paciente.id}:${this.paciente.reservaId ?? ''}:${this.paciente.especialidadId ?? ''}`
      : null;
    if (claveActual !== this.pacienteContextoClave) {
      this.pacienteContextoClave = claveActual;
      this.nueva();
    }
    this.vista = this.paciente ? 'formulario' : 'listado';
    this.atencionEspecialidadId = this.paciente?.especialidadId ?? null;

    if (this.paciente?.id) {
      this.cargarEstadoAfiliadoContexto(this.paciente.id);
      this.cargarSignosVitalesPaciente(this.paciente.id, this.paciente.reservaId ?? null);
      this.cargarHistorialClinico(this.paciente.id, this.paciente.ci);
    } else {
      this.signosVitalesActuales = null;
      this.estadoAfiliado = null;
      this.historialNotas = [];
      this.historialPrescripciones = [];
      this.historialLaboratorios = [];
    }

    if (!this.catalogosCargados) {
      forkJoin({
        especialidades: this.medicoService.listarEspecialidades(),
        consultorios: this.medicoService.listarConsultorios()
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ especialidades, consultorios }) => {
        this.especialidades = especialidades;
        this.consultoriosMapa = new Map(consultorios.map(c => [c.cns_id, c]));
        this.cargandoEspecialidades = false;
        this.catalogosCargados = true;
        if (this.vista === 'listado') {
          this.cargarPacientesAtendidos();
        } else if (this.paciente && this.atencionEspecialidadId) {
          this.prepararFichaDesdeContexto(this.paciente, this.atencionEspecialidadId);
        }
      });
    } else if (this.vista === 'listado') {
      this.cargarPacientesAtendidos();
    } else if (this.paciente && this.atencionEspecialidadId) {
      this.prepararFichaDesdeContexto(this.paciente, this.atencionEspecialidadId);
    }
  }

  nombreEspecialidad(id: number | 'TODAS' | null): string {
    if (id === 'TODAS' || id == null) return 'Todas las especialidades';
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  onFechaChange(): void {
    if (/^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion)) {
      this.cargarPacientesAtendidos();
    }
  }

  /** Carga en vivo los pacientes admitidos (reserva en estado 'atendida'), para todas o una especialidad. */
  cargarPacientesAtendidos(): void {
    if (!this.catalogosCargados) return;
    this.recargarLista$.next();
  }

  private mapearPaciente(r: Reserva, p: Paciente, notasReserva: (NotaConsulta & { id: number; fecha: string })[] = []): PacienteAtendido {
    const signosRegistrados = notasReserva.some(n => this.tieneSignosVitales(n));
    const consultaRegistrada = notasReserva.some(n => this.tieneNotaMedica(n));
    const enAtencion = !consultaRegistrada && (
      r.rsr_fichaje_estado === 'EN_CONSULTA' ||
      this.pacienteContexto.pacienteActual?.reservaId === r.rsr_id
    );

    let estadoConsulta: PacienteAtendido['estadoConsulta'] = 'PENDIENTE';
    let estadoConsultaEtiqueta = 'Pendiente';
    let estadoConsultaColor: PacienteAtendido['estadoConsultaColor'] = 'warning';
    if (consultaRegistrada) {
      estadoConsulta = 'ATENDIDA';
      estadoConsultaEtiqueta = 'Atendida';
      estadoConsultaColor = 'success';
    } else if (enAtencion) {
      estadoConsulta = 'EN_ATENCION';
      estadoConsultaEtiqueta = 'En atención';
      estadoConsultaColor = 'primary';
    }

    return {
      reserva: r,
      paciente: p,
      numeroFicha: `F-${String(r.rsr_id).padStart(5, '0')}`,
      matricula: p.matricula || 'Sin matrícula',
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      signosRegistrados,
      consultaRegistrada,
      estadoConsulta,
      estadoConsultaEtiqueta,
      estadoConsultaColor,
    };
  }

  /** Selecciona un paciente del listado y abre el formulario de consulta para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.pacienteContextoClave = `${item.paciente.id}:${item.reserva.rsr_id}:${item.reserva.rsr_especialidad_id ?? ''}`;
    this.nueva();
    this.atencionEspecialidadId = item.reserva.rsr_especialidad_id;
    this.cargarEstadoAfiliadoContexto(item.paciente.id);
    this.cargarSignosVitalesPaciente(item.paciente.id, item.reserva.rsr_id);
    this.cargarHistorialClinico(item.paciente.id, item.ci);
    this.prepararFicha({
      paciente: item.paciente,
      especialidadId: item.reserva.rsr_especialidad_id,
      ci: item.ci,
    });
    this.vista = 'formulario';
  }

  private cargarHistorialClinico(personaId: number, ciPaciente: string): void {
    this.cargandoHistorial = true;
    const ciNorm = (ciPaciente || '').trim().toLowerCase();
    forkJoin({
      notas: this.clinicoService.listarNotasConsulta({ pacienteId: personaId }).pipe(catchError(() => of([]))),
      prescripciones: this.prescripcionService.consultarPrescripciones(personaId).pipe(catchError(() => of([] as Prescripcion[]))),
      laboratorios: this.labService.consultarSolicitudes().pipe(catchError(() => of([] as SolicitudLab[]))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ notas, prescripciones, laboratorios }) => {
      this.historialNotas = notas
        .filter(n => this.tieneNotaMedica(n))
        .sort((a, b) => b.id - a.id);

      const reservaIdActual = this.paciente?.reservaId ?? null;
      if (reservaIdActual != null && !this.ultimaNotaGuardada) {
        this.ultimaNotaGuardada = this.historialNotas.find(n => n.reservaId === reservaIdActual) ?? null;
      }

      this.historialPrescripciones = prescripciones
        .filter(pr => pr.prs_paciente_id === personaId)
        .sort((a, b) => b.prs_id - a.prs_id);

      this.historialLaboratorios = ciNorm && ciNorm !== 's/d'
        ? laboratorios
            .filter(lab => (lab.ci || '').trim().toLowerCase() === ciNorm)
            .sort((a, b) => b.id - a.id)
        : [];

      this.cargandoHistorial = false;
    });
  }

  private tieneNotaMedica(n: NotaConsulta): boolean {
    return Boolean(
      n.subjetivo?.trim() ||
      n.objetivo?.trim() ||
      n.analisis?.trim() ||
      n.plan?.trim() ||
      n.indicaciones?.trim() ||
      n.diagnosticoId != null
    );
  }

  get diagnosticosFiltrados(): Diagnostico[] {
    const term = this.busquedaCie10.trim().toLowerCase();
    if (!term) return this.diagnosticos;
    const filtrados = this.diagnosticos.filter(d =>
      d.dgn_codigo_cie10.toLowerCase().includes(term) ||
      d.dgn_nombre.toLowerCase().includes(term)
    );
    if (this.form.diagnosticoId != null && !filtrados.some(d => d.dgn_id === this.form.diagnosticoId)) {
      const actual = this.diagnosticos.find(d => d.dgn_id === this.form.diagnosticoId);
      if (actual) return [actual, ...filtrados];
    }
    return filtrados;
  }

  get sugerenciasCie10(): Diagnostico[] {
    if (!this.busquedaCie10.trim()) return [];
    return this.diagnosticosFiltrados.slice(0, 8);
  }

  seleccionarDiagnosticoRapido(d: Diagnostico): void {
    this.form.diagnosticoId = d.dgn_id;
    this.busquedaCie10 = '';
  }

  private cargarSignosVitalesPaciente(personaId: number, reservaId: number | null): void {
    this.cargandoSignosVitales = true;
    const consulta$ = reservaId
      ? this.clinicoService.listarNotasConsulta({ reservaId }).pipe(
          switchMap(porReserva => {
            const deCita = [...porReserva].reverse().find(n => this.tieneSignosVitales(n));
            if (deCita) return of([deCita]);
            return this.clinicoService.listarNotasConsulta({ pacienteId: personaId });
          })
        )
      : this.clinicoService.listarNotasConsulta({ pacienteId: personaId });

    consulta$.pipe(
      catchError(() => of([])),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(notas => {
      this.signosVitalesActuales = [...notas].reverse().find(n => this.tieneSignosVitales(n)) ?? null;
      this.cargandoSignosVitales = false;
    });
  }

  private tieneSignosVitales(n: NotaConsulta): boolean {
    return n.peso != null || n.talla != null || n.perimetroCefalico != null ||
      n.temperatura != null || !!n.presionArterial || n.saturacion != null ||
      n.frecuenciaCardiaca != null || n.frecuenciaRespiratoria != null || !!n.observaciones;
  }

  imcSignosActuales(): number | null {
    const s = this.signosVitalesActuales;
    if (!s) return null;
    if (s.imc != null) return s.imc;
    return calcularImc(s.peso, s.talla);
  }

  private prepararFichaDesdeContexto(ctx: PacienteContexto, especialidadId: number): void {
    const codigo = codigoEspecialidad(this.especialidades, especialidadId);
    const esperado = this.fichas.tieneFicha(codigo) ? codigo : null;
    if (this.codigoEspecialidad === esperado && Object.keys(this.fichaDatos).length > 0) return;

    this.padron.obtenerPaciente(ctx.id).pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(pac => {
      if (!pac) return;
      this.prepararFicha({
        paciente: pac,
        especialidadId,
        ci: pac.numeroDocumento ?? 'S/D',
      });
    });
  }

  private cargarEstadoAfiliadoContexto(personaId: number): void {
    this.consultaExternaSrv.obtenerEstadoAfiliado(personaId).pipe(catchError(() => of(null))).subscribe(est => {
      this.estadoAfiliado = est;
    });
  }

  get atencionEsMedicinaGeneral(): boolean {
    const esp = this.especialidades.find(e => e.spc_id === this.atencionEspecialidadId);
    return esMedicinaGeneralEsp(esp);
  }

  get nombreEspecialidadAtencion(): string {
    return this.nombreEspecialidad(this.atencionEspecialidadId) || 'Consulta Externa';
  }

  /**
   * Arranca la ficha con los datos previos del paciente (último odontograma,
   * antecedentes obstétricos…) para que el médico corrija en vez de retipear.
   */
  private prepararFicha(item: { paciente: Paciente; especialidadId: number; ci: string }): void {
    const codigo = codigoEspecialidad(this.especialidades, item.especialidadId);
    this.codigoEspecialidad = this.fichas.tieneFicha(codigo) ? codigo : null;
    this.fichaDatos = {};
    this.fichaInicial = '{}';
    if (!this.codigoEspecialidad) return;

    // La ficha ginecológica no aplica a un paciente registrado como masculino.
    if (this.codigoEspecialidad === CODIGO_ESPECIALIDAD.GINECOLOGIA && item.paciente.sexo !== 'F') {
      this.codigoEspecialidad = null;
      return;
    }

    this.fichaDatos = this.fichas.vacia(this.codigoEspecialidad);
    this.fichaInicial = JSON.stringify(this.fichaDatos);

    this.fichas.cargarPrevia(this.codigoEspecialidad, item.paciente.id, item.ci).subscribe(datos => {
      this.fichaDatos = datos;
      this.fichaInicial = JSON.stringify(datos);
    });
    this.cargarContextoFicha(item.paciente);
  }

  /** El odontograma es un arreglo; el resto de las fichas son objetos planos. */
  get odontograma(): FichaOdontologica['odontograma'] {
    return (this.fichaDatos as FichaOdontologica).odontograma ?? [];
  }

  set odontograma(piezas: FichaOdontologica['odontograma']) {
    this.fichaDatos = { odontograma: piezas };
  }

  get fichaGinecologica(): FichaGinecologica { return this.fichaDatos as FichaGinecologica; }
  set fichaGinecologica(v: FichaGinecologica) { this.fichaDatos = v; }

  get fichaObstetrica(): FichaObstetrica { return this.fichaDatos as FichaObstetrica; }
  set fichaObstetrica(v: FichaObstetrica) { this.fichaDatos = v; }

  get fichaPediatrica(): FichaPediatrica { return this.fichaDatos as FichaPediatrica; }
  set fichaPediatrica(v: FichaPediatrica) { this.fichaDatos = v; }

  get fichaOftalmologica(): FichaOftalmologica { return this.fichaDatos as FichaOftalmologica; }
  set fichaOftalmologica(v: FichaOftalmologica) { this.fichaDatos = v; }

  /**
   * Carga lo que cada ficha necesita de contexto: la serie de controles para la
   * curva obstétrica, la antropometría y las tablas OMS para pediatría.
   */
  private cargarContextoFicha(paciente: Paciente): void {
    this.controlesObstetricos = [];
    this.medicionesPediatricas = [];
    this.tablasOms = null;
    this.responsablePediatrico = null;
    this.inmunizaciones = null;

    if (this.codigoEspecialidad === CODIGO_ESPECIALIDAD.OBSTETRICIA) {
      this.fichas.historial(this.codigoEspecialidad, paciente.id)
        .subscribe(lista => this.controlesObstetricos = lista as FichaObstetrica[]);
    }

    if (this.codigoEspecialidad === CODIGO_ESPECIALIDAD.PEDIATRIA) {
      this.cargarPediatria(paciente);
    }
  }

  private cargarPediatria(p: Paciente): void {

    if (p.titularNombre) {
      this.responsablePediatrico = {
        nombre: p.titularNombre,
        parentesco: p.parentesco ? `Titular (${p.parentesco.toLowerCase()} del paciente)` : 'Titular',
      };
    }

    // Antropometría: sale de las notas de consulta anteriores, que es donde se
    // registran peso, talla y perímetro cefálico.
    this.clinicoService.listarNotasConsulta({ pacienteId: p.id }).subscribe(notas => {
      this.medicionesPediatricas = notas
        .filter(n => n.peso != null || n.talla != null || n.perimetroCefalico != null)
        .map(n => ({
          fecha: n.fecha,
          edadMeses: edadEnMeses(p.fechaNacimiento, n.fecha),
          peso: n.peso,
          talla: n.talla,
          perimetroCefalico: n.perimetroCefalico,
          imc: calcularImc(n.peso, n.talla),
        }));
    });

    // Las tablas OMS se traen sólo acá: no entran al bundle.
    const sufijo = p.sexo === 'F' ? 'f' : 'm';
    const tabla = (nombre: string) => this.datos
      .cargarJson<{ filas: number[][] }>(`oms/${nombre}-${sufijo}.json`)
      .pipe(map(({ filas }) => filas.map(([x, l, m, s]) => ({ x, l, m, s } as FilaLms))));

    forkJoin({
      pesoEdad: tabla('peso-edad'),
      tallaEdad: tabla('talla-edad'),
      imcEdad: tabla('imc-edad'),
      pcEdad: tabla('pc-edad'),
    }).pipe(catchError(() => of(null))).subscribe(t => this.tablasOms = t);

    // Vacunación se consulta por documento; sin documento no se puede verificar.
    if (!p.numeroDocumento) return;
    forkJoin({
      catalogo: this.vacunacion.listarCatalogo().pipe(catchError(() => of([]))),
      aplicaciones: this.vacunacion.listarAplicaciones(p.numeroDocumento).pipe(catchError(() => of([]))),
    }).subscribe(({ catalogo, aplicaciones }) => {
      // Las dosis requeridas viven en el catálogo; la aplicación sólo dice cuál se puso.
      const porId = new Map(catalogo.map(v => [v.vac_id, v]));
      const conteo = new Map<number, number>();
      aplicaciones
        .filter(a => a.apv_estado !== 'anulada')
        .forEach(a => conteo.set(a.apv_vacuna_id, (conteo.get(a.apv_vacuna_id) ?? 0) + 1));

      this.inmunizaciones = [...conteo.entries()].map(([id, aplicadas]) => ({
        vacuna: porId.get(id)?.vac_nombre ?? `Vacuna #${id}`,
        aplicadas,
        requeridas: porId.get(id)?.vac_dosis_requeridas ?? aplicadas,
      }));
    });
  }

  /** Vuelve al listado de admitidos, pidiendo confirmación si hay datos sin guardar. */
  async volverAlListado(): Promise<void> {
    const fichaTocada = JSON.stringify(this.fichaDatos) !== this.fichaInicial;
    const hayDatos = !!(this.form.subjetivo || this.form.objetivo || this.form.analisis || this.form.plan || this.form.diagnosticoId || this.form.indicaciones)
      || fichaTocada;
    if (!this.guardado && hayDatos) {
      const ok = await this.confirm.confirmar({
        titulo: 'Descartar registro',
        mensaje: '¿Desea descartar los datos ingresados?',
        textoConfirmar: 'Descartar',
        peligroso: true
      });
      if (!ok) return;
    }
    this.nueva();
    this.pacienteContexto.limpiar();
    this.paciente = null;
    this.vista = 'listado';
    if (this.especialidades.length === 0) {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
        this.cargarPacientesAtendidos();
      });
    } else {
      this.cargarPacientesAtendidos();
    }
  }

  private hoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  onErrorVoz(msg: string): void {
    this.toastService.error(msg);
  }

  procesarTranscripcion(texto: string): void {
    this.procesandoVoz = true;
    this.deepseekService.extraerCampos(texto, this.diagnosticos, this.form).subscribe({
      next: extraccion => {
        // Aplicar campos: no sobreescribir si ya tienen valor
        if (extraccion.subjetivo && !this.form.subjetivo) {
          this.form.subjetivo = extraccion.subjetivo;
        }
        if (extraccion.objetivo && !this.form.objetivo) {
          this.form.objetivo = extraccion.objetivo;
        }
        if (extraccion.analisis && !this.form.analisis) {
          this.form.analisis = extraccion.analisis;
        }
        if (extraccion.plan && !this.form.plan) {
          this.form.plan = extraccion.plan;
        }
        if (extraccion.diagnosticoId != null && !this.form.diagnosticoId) {
          this.form.diagnosticoId = extraccion.diagnosticoId;
        }
        if (extraccion.diagnosticoTipo) {
          this.form.diagnosticoTipo = extraccion.diagnosticoTipo;
        }
        if (extraccion.indicaciones && !this.form.indicaciones) {
          this.form.indicaciones = extraccion.indicaciones;
        }

        this.camposFaltantes = extraccion.camposFaltantes ?? [];
        this.procesandoVoz = false;

        if (this.camposFaltantes.length === 0) {
          this.toastService.exito('Formulario completado por voz');
        } else {
          const etiquetas: Record<string, string> = {
            subjetivo: 'Subjetivo',
            objetivo: 'Objetivo',
            analisis: 'Análisis',
            plan: 'Plan',
            diagnosticoId: 'Diagnóstico',
            diagnosticoTipo: 'Tipo de diagnóstico',
            indicaciones: 'Indicaciones'
          };
          const nombres = this.camposFaltantes
            .map(c => etiquetas[c] ?? c)
            .join(', ');
          this.toastService.advertencia(`Faltan datos: ${nombres}. Puedes seguir dictando.`);
          if (!this.avisoFaltantesEnviado) {
            this.avisoFaltantesEnviado = true;
            this.pushNotificationService.mostrar(
              'Ops, creo que te olvidaste llenar un dato',
              'o quizás 2 👀'
            );
          }
        }
      },
      error: (err: Error) => {
        this.procesandoVoz = false;
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  nombreDiagnostico(id: number | null): string {
    if (!id) return '';
    const d = this.diagnosticos.find(x => x.dgn_id === id);
    return d ? `${d.dgn_codigo_cie10} — ${d.dgn_nombre}` : '';
  }

  guardar(): void {
    if (this.guardando) return;
    if (!this.paciente?.id || !this.paciente?.derechosVigentes) {
      this.toastService.error('Para pasar a Consulta Médica el paciente debe estar verificado en Afiliaciones con derechos vigentes.');
      return;
    }
    if (!this.form.subjetivo.trim() || !this.form.diagnosticoId) {
      this.toastService.advertencia('Complete al menos el motivo de consulta (Subjetivo) y seleccione un diagnóstico CIE-10.');
      return;
    }

    this.guardando = true;
    this.clinicoService.crearNotaConsulta({
      pacienteId: this.paciente.id,
      reservaId: this.paciente?.reservaId ?? null,
      subjetivo: this.form.subjetivo.trim(),
      objetivo: this.form.objetivo.trim(),
      analisis: this.form.analisis.trim(),
      plan: this.form.plan.trim(),
      diagnosticoId: this.form.diagnosticoId,
      diagnosticoTipo: this.form.diagnosticoTipo,
      indicaciones: this.form.indicaciones.trim()
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: nota => {
        this.guardando = false;
        this.guardado = true;
        this.ultimaNotaGuardada = nota;
        this.historialNotas = [nota, ...this.historialNotas.filter(n => n.id !== nota.id)];
        this.pacienteContexto.actualizarAtencion({
          notaConsultaId: nota.id,
          diagnosticoId: this.form.diagnosticoId,
        });
        this.paciente = this.pacienteContexto.pacienteActual;
        this.toastService.exito('Nota de consulta guardada correctamente.');
        if (this.codigoEspecialidad) this.guardarFicha(nota.id);
        // Consulta guardada = atención cerrada: si el paciente vino de una reserva del
        // worklist, se refleja el cambio para que el dashboard deje de listarla como pendiente.
        if (this.paciente?.reservaId != null) {
          this.reservaService.actualizarEstado(this.paciente.reservaId, 'atendida').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.')
          });
        }
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la nota de consulta.');
      }
    });
  }

  /**
   * Registra la ficha de la especialidad vinculada a la nota recién creada.
   * Si falla, se avisa pero NO se bloquea el cierre de la atención: la nota
   * clínica ya quedó guardada.
   */
  private guardarFicha(notaConsultaId: number): void {
    if (!this.paciente || !this.codigoEspecialidad) return;

    this.fichas.guardar(this.codigoEspecialidad, {
      personaId: this.paciente.id,
      ci: this.paciente.ci,
      nombreCompleto: this.paciente.nombreCompleto,
      reservaId: this.paciente.reservaId,
      notaConsultaId,
      motivo: this.form.subjetivo?.trim() || 'Consulta',
      diagnostico: this.nombreDiagnostico(this.form.diagnosticoId) || this.form.analisis?.trim() || 'Sin diagnóstico registrado',
    }, this.fichaDatos).subscribe({
      next: () => this.fichaInicial = JSON.stringify(this.fichaDatos),
      error: err => this.toastService.error(
        err?.error?.error?.message ?? 'La nota se guardó, pero no se pudo registrar la ficha de la especialidad.'
      )
    });
  }

  nueva(): void {
    this.form = {
      subjetivo: '', objetivo: '', analisis: '', plan: '',
      diagnosticoId: null, diagnosticoTipo: 'definitivo', indicaciones: ''
    };
    this.guardando = false;
    this.guardado = false;
    this.ultimaNotaGuardada = null;
    this.busquedaCie10 = '';
    this.fichaDatos = {};
    this.fichaInicial = '{}';
    this.camposFaltantes = [];
    this.avisoFaltantesEnviado = false;
    this.procesandoVoz = false;
  }

  continuarAPrescripcion(): void {
    this.pacienteContexto.actualizarAtencion({
      notaConsultaId: this.ultimaNotaGuardada?.id ?? this.paciente?.notaConsultaId ?? null,
      diagnosticoId: this.form.diagnosticoId ?? this.ultimaNotaGuardada?.diagnosticoId ?? this.paciente?.diagnosticoId ?? null,
    });
    this.router.navigate(['/consulta-externa/prescripcion']);
  }

  irADerivar(modo: 'INTERNA' | 'EXTERNA'): void {
    if (modo === 'EXTERNA' && this.atencionEsMedicinaGeneral) {
      this.toastService.advertencia('Medicina General no puede derivar directo a Consultores Externos; derive primero a Medicina Interna, Medicina Familiar o especialidad interna.');
      return;
    }
    const queryParams: Record<string, string | number> = { nuevo: '1', modo };
    if (this.atencionEspecialidadId) queryParams['origen'] = this.atencionEspecialidadId;
    this.router.navigate(['/consulta-externa/interconsultas'], { queryParams });
  }

  irASignosVitales(): void {
    this.router.navigate(['/consulta-externa/signos-vitales']);
  }

  irALaboratorio(): void {
    this.router.navigate(['/consulta-externa/laboratorio'], { queryParams: { nuevo: '1' } });
  }

  irAAdmisionAfiliados(): void {
    this.router.navigate(['/consulta-externa/admision']);
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate(['/consulta-externa/dashboard']);
  }
}
