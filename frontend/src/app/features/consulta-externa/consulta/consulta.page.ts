import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FichajeService } from '../../fichaje/fichaje.service';
import { Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, take } from 'rxjs/operators';
import { Diagnostico, opcionesDiagnostico } from '../../../core/models/clinico.model';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { ClinicoService } from '../../../core/services/clinico.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { PushNotificationService } from '../../../shared/services/push-notification.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { LaboratorioService } from '../../../core/services/laboratorio.service';
import { ConsultaExternaService } from '../../../core/services/consulta-externa.service';
import { FichaEspecialidadService } from '../../../core/services/ficha-especialidad.service';
import {
  DatosFicha, FichaGinecologica, FichaObstetrica, FichaOdontologica,
  FichaOftalmologica, FichaPediatrica,
} from '../../../core/models/ficha-especialidad.model';
import { MedicionAntropometrica, TablasOms } from '../../../shared/components/ficha-pediatrica/ficha-pediatrica.component';
import { DataService } from '../../../core/services/data.service';
import { VacunacionService } from '../../../core/services/vacunacion.service';
import { calcularImc, edadEnMeses, FilaLms } from '../../../core/utils/antropometria.util';
import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';
import { AuthService } from '../../../core/services/auth.service';

/** Fila del listado de pacientes admitidos hoy (esperando consulta médica). */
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
  selector: 'app-consulta',
  templateUrl: './consulta.page.html',
  styleUrls: ['./consulta.page.scss']
})
export class ConsultaPage implements OnInit {
  diagnosticos: Diagnostico[] = [];
  diagnosticosOpc: ReturnType<typeof opcionesDiagnostico> = [];
  cargando = true;
  guardado = false;

  procesandoVoz = false;
  camposFaltantes: string[] = [];
  private readonly fichaje = inject(FichajeService);
  private readonly destroyRef = inject(DestroyRef);
  private catalogosCargados = false;
  private pacienteContextoClave: string | null = null;
  private readonly recargarLista$ = new Subject<void>();
  guardandoFichaje = false;
  cargandoBorrador = false;
  llamandoTv = false;
  llamadoTv = false;

  get enFichaje(): boolean {
    return this.router.url.startsWith('/consulta-externa/fichaje/');
  }
  get puedeSolicitarDesvinculacion(): boolean {
    return ['admin', 'medico'].includes(this.auth.obtenerRolActual()?.rls_codigo ?? '');
  }
  private avisoFaltantesEnviado = false;

  paciente: PacienteContexto | null = null;

  /** El módulo siempre arranca en el listado de admitidos de hoy, salvo que ya venga un paciente en contexto. */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | null = null;
  cargandoEspecialidades = true;
  readonly fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  /**
   * Ficha específica de la especialidad de la atención. Se edita sólo en memoria
   * y se persiste recién al guardar la nota: crearla al abrir dejaría registros
   * huérfanos si el médico cancela.
   */
  readonly codigos = CODIGO_ESPECIALIDAD;
  codigoEspecialidad: string | null = null;
  fichaDatos: DatosFicha = {};
  private fichaInicial = '{}';
  cargandoFicha = false;
  errorFicha = false;
  private contextoFicha: PacienteContexto | null = null;
  private cargaFicha = 0;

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
    private auth: AuthService,
    private prescripcionService: PrescripcionService,
    private labService: LaboratorioService,
    private consultaExternaSrv: ConsultaExternaService,
    private router: Router
  ) {}

  // [PREVIEW cbc7d79] Sincronización de vista inicial (aditivo)
  protected sincronizarVistaInicial(): void {
    const ctx = this.pacienteContexto.pacienteActual;
    const claveActual = ctx ? `${ctx.id}-${ctx.reservaId ?? 'sin'}` : null;
    if (claveActual !== this.pacienteContextoClave) {
      this.pacienteContextoClave = claveActual;
      this.paciente = ctx;
      this.vista = ctx ? 'formulario' : 'listado';
    }
    if (!this.catalogosCargados && this.especialidades.length > 0) {
      this.catalogosCargados = true;
    }
  }

  ngOnInit(): void {
    this.medicoService.listarEspecialidades().pipe(take(1)).subscribe(lista => {
      this.especialidades = lista;
      this.cargandoEspecialidades = false;
    });
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });

    this.clinicoService.listarDiagnosticos().subscribe(lista => {
      this.diagnosticos = lista;
      this.diagnosticosOpc = opcionesDiagnostico(lista);
      this.cargando = false;
    });
  }

  /** Ionic conserva las páginas: cada ingreso debe comprobar el paciente y su reserva. */
  ionViewWillEnter(): void {
    const contexto = this.pacienteContexto.pacienteActual;
    if (contexto === this.contextoFicha) return;
    this.contextoFicha = contexto;
    this.nueva();
    this.codigoEspecialidad = null;
    this.paciente = contexto;
    this.vista = contexto ? 'formulario' : 'listado';
    if (!contexto?.reservaId) return;
    this.cargarFichaDeContexto();
    if (this.enFichaje) {
      this.cargandoBorrador = true;
      this.fichaje.borrador(contexto.reservaId).subscribe({
        next: borrador => {
          this.cargandoBorrador = false;
          if (borrador && this.paciente === contexto) {
            const { subjetivo, objetivo, analisis, plan, indicaciones, diagnosticoId, diagnosticoTipo } = borrador;
            this.form = {
              subjetivo: subjetivo ?? '', objetivo: objetivo ?? '', analisis: analisis ?? '', plan: plan ?? '',
              indicaciones: indicaciones ?? '', diagnosticoId: diagnosticoId ?? null,
              diagnosticoTipo: diagnosticoTipo === 'presuntivo' ? 'presuntivo' : 'definitivo',
            };
          }
        },
        error: err => {
          this.cargandoBorrador = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo recuperar el borrador.');
        }
      });
    }
  }

  cargarFichaDeContexto(): void {
    const contexto = this.paciente;
    if (!contexto?.reservaId) return;
    const carga = ++this.cargaFicha;
    this.errorFicha = false;
    if (contexto.codigoEspecialidad === CODIGO_ESPECIALIDAD.ODONTOLOGIA ||
        contexto.codigoEspecialidad === CODIGO_ESPECIALIDAD.GINECOLOGIA) {
      this.iniciarFicha(contexto.codigoEspecialidad, contexto.id, contexto.ci);
      return;
    }
    this.cargandoFicha = true;
    const fechaReserva = contexto.fechaReserva ?? this.fechaValidacion;
    forkJoin([this.medicoService.listarEspecialidades().pipe(take(1)),
      this.reservaService.reservasEnRango(fechaReserva, fechaReserva),
      this.padron.obtenerPaciente(contexto.id)]).subscribe({
      next: ([especialidades, reservas, paciente]) => {
        if (carga !== this.cargaFicha || this.pacienteContexto.pacienteActual !== contexto) return;
        this.especialidades = especialidades;
        const reserva = reservas.find(r => r.rsr_id === contexto.reservaId && r.rsr_persona_id === contexto.id);
        this.cargandoFicha = false;
        if (!reserva) { this.errorFicha = true; return; }
        this.prepararFicha(this.mapearPaciente(reserva, paciente));
      },
      error: () => {
        if (carga !== this.cargaFicha) return;
        this.cargandoFicha = false;
        this.errorFicha = true;
      }
    });
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  /** Carga los pacientes admitidos hoy (reserva en estado 'atendida') para la especialidad elegida. */
  private cargarPacientesAtendidos(): void {
    if (!this.especialidadId) {
      this.pacientesAtendidos = [];
      return;
    }
    this.cargandoPacientes = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId) &&
          r.rsr_fecha === this.fechaValidacion &&
          !r.rsr_fichaje_estado && r.rsr_estado === 'atendida'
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

  /** Selecciona un paciente del listado y abre el formulario de consulta para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, codigoEspecialidad(this.especialidades, item.reserva.rsr_especialidad_id));
    this.nueva();
    this.paciente = this.pacienteContexto.pacienteActual;
    this.contextoFicha = this.paciente;
    this.prepararFicha(item);
    this.vista = 'formulario';
  }

  /**
   * Arranca la ficha con los datos previos del paciente (último odontograma,
   * antecedentes obstétricos…) para que el médico corrija en vez de retipear.
   */
  private prepararFicha(item: PacienteAtendido): void {
    const codigo = codigoEspecialidad(this.especialidades, item.reserva.rsr_especialidad_id);
    this.iniciarFicha(codigo, item.paciente.id, item.ci);
    this.cargarContextoFicha(item);
  }

  private iniciarFicha(codigo: string | null, personaId: number, ci: string): void {
    const carga = ++this.cargaFicha;
    this.codigoEspecialidad = this.fichas.tieneFicha(codigo) ? codigo : null;
    this.errorFicha = false;
    this.cargandoFicha = false;
    this.fichaDatos = this.codigoEspecialidad ? this.fichas.vacia(this.codigoEspecialidad) : {};
    this.fichaInicial = JSON.stringify(this.fichaDatos);
    if (!this.codigoEspecialidad) return;
    this.cargandoFicha = true;
    this.fichas.cargarPrevia(this.codigoEspecialidad, personaId, ci).subscribe({
      next: datos => {
        if (carga !== this.cargaFicha || this.pacienteContexto.pacienteActual?.id !== personaId) return;
        this.fichaDatos = datos;
        this.fichaInicial = JSON.stringify(datos);
        this.cargandoFicha = false;
      },
      error: () => {
        if (carga !== this.cargaFicha) return;
        this.cargandoFicha = false;
        this.errorFicha = true;
      }
    });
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
  private cargarContextoFicha(item: PacienteAtendido): void {
    this.controlesObstetricos = [];
    this.medicionesPediatricas = [];
    this.tablasOms = null;
    this.responsablePediatrico = null;
    this.inmunizaciones = null;

    if (this.codigoEspecialidad === CODIGO_ESPECIALIDAD.OBSTETRICIA) {
      this.fichas.historial(this.codigoEspecialidad, item.paciente.id)
        .subscribe(lista => this.controlesObstetricos = lista as FichaObstetrica[]);
    }

    if (this.codigoEspecialidad === CODIGO_ESPECIALIDAD.PEDIATRIA) {
      this.cargarPediatria(item);
    }
  }

  private cargarPediatria(item: PacienteAtendido): void {
    const p = item.paciente;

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
    if (this.enFichaje) {
      void this.router.navigate(['/consulta-externa/fichaje/consultorios']);
      return;
    }
    this.paciente = null;
    this.vista = 'listado';
    if (this.especialidades.length === 0) {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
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
    if (this.cargandoFicha || this.errorFicha || this.guardandoFichaje || this.cargandoBorrador) return;
    const fichaje = this.enFichaje;
    const reservaId = this.paciente?.reservaId;
    if (fichaje && !reservaId) return;
    const datos = {
      subjetivo: this.form.subjetivo,
      objetivo: this.form.objetivo,
      analisis: this.form.analisis,
      plan: this.form.plan,
      diagnosticoId: this.form.diagnosticoId,
      diagnosticoTipo: this.form.diagnosticoTipo,
      indicaciones: this.form.indicaciones
    };
    const peticion = fichaje && reservaId
      ? this.fichaje.finalizar(reservaId, datos)
      : this.clinicoService.crearNotaConsulta({ ...datos, pacienteId: this.paciente?.id ?? null, reservaId: reservaId ?? null });
    this.guardandoFichaje = fichaje;
    peticion.subscribe({
      next: nota => {
        this.guardandoFichaje = false;
        this.guardado = true;
        this.toastService.exito('Nota de consulta guardada correctamente.');
        if (this.codigoEspecialidad) this.guardarFicha(nota.id);
        if (!fichaje && this.paciente?.reservaId != null) {
          this.reservaService.actualizarEstado(this.paciente.reservaId, 'atendida').subscribe({
            error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.')
          });
        }
      },
      error: err => {
        this.guardandoFichaje = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la nota de consulta.');
      }
    });
  }

  guardarBorrador(): void {
    const reservaId = this.paciente?.reservaId;
    if (!reservaId || this.guardandoFichaje || this.cargandoBorrador) return;
    this.guardandoFichaje = true;
    this.fichaje.guardarBorrador(reservaId, this.form).subscribe({
      next: () => {
        this.guardandoFichaje = false;
        this.toastService.exito('Borrador guardado.');
      },
      error: err => {
        this.guardandoFichaje = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el borrador.');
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
    this.cargaFicha++;
    this.cargandoFicha = false;
    this.errorFicha = false;
    this.form = {
      subjetivo: '', objetivo: '', analisis: '', plan: '',
      diagnosticoId: null, diagnosticoTipo: 'definitivo', indicaciones: ''
    };
    this.guardado = false;
    this.fichaDatos = {};
    this.fichaInicial = '{}';
    this.camposFaltantes = [];
    this.avisoFaltantesEnviado = false;
    this.procesandoVoz = false;
  }

  continuarAPrescripcion(): void {
    this.router.navigate([this.enFichaje ? '/consulta-externa/fichaje/consultorios/prescripcion' : '/consulta-externa/prescripcion']);
  }

  /** Deriva la desvinculación laboral a su formulario desde la atención cerrada. */
  registrarDesvinculacion(): void {
    if (!this.guardado || !this.puedeSolicitarDesvinculacion || !this.paciente || this.paciente.rol !== 'TITULAR') return;
    this.router.navigate(['/vigencia-derechos/bajas'], {
      queryParams: { personaId: this.paciente.id, origen: 'consulta-externa' },
    });
  }

  solicitarLaboratorio(): void {
    const ruta = this.enFichaje
      ? '/consulta-externa/fichaje/consultorios/laboratorio'
      : '/consulta-externa/laboratorio';
    this.router.navigate([ruta], {
      queryParams: {
        nuevo: '1',
        pacienteId: this.paciente?.id ?? undefined,
        reservaId: this.paciente?.reservaId ?? undefined,
      }
    });
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate([this.enFichaje ? '/consulta-externa/fichaje/consultorios' : '/consulta-externa/dashboard']);
  }

  llamarPacienteEnTv(): void {
    const reservaId = this.paciente?.reservaId;
    if (!reservaId || this.llamandoTv) return;
    this.llamandoTv = true;
    const esp = this.especialidades.find(e => e.spc_id === this.especialidadId)?.spc_nombre || 'Consulta Externa';
    const destino = `Consultorio · ${esp} · ${this.paciente?.nombreCompleto ?? 'Paciente'}`;
    this.fichaje.llamarEnTv(reservaId, destino).subscribe({
      next: () => {
        this.llamandoTv = false;
        this.llamadoTv = true;
        this.toastService.exito(`${this.paciente?.nombreCompleto ?? 'Paciente'} llamado a Consultorio en TV.`);
      },
      error: err => {
        this.llamandoTv = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo enviar el llamado a Pantalla TV.');
      }
    });
  }
}
