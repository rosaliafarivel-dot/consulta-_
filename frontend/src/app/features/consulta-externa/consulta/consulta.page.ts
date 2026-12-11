import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Diagnostico } from '../../../core/models/clinico.model';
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

/** Fila del listado de pacientes admitidos hoy (esperando consulta médica). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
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
  cargando = true;
  guardado = false;

  procesandoVoz = false;
  camposFaltantes: string[] = [];
  private avisoFaltantesEnviado = false;

  paciente: PacienteContexto | null = null;
  estadoAfiliado: EstadoAfiliadoConsulta | null = null;
  atencionEspecialidadId: number | null = null;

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
    private router: Router
  ) {}

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = this.paciente ? 'formulario' : 'listado';
    this.atencionEspecialidadId = this.paciente?.especialidadId ?? null;

    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.cargandoEspecialidades = false;
      if (this.vista === 'listado') {
        this.cargarPacientesAtendidos();
      }
    });
    if (this.paciente?.id) {
      this.cargarEstadoAfiliadoContexto(this.paciente.id);
    }
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });

    this.clinicoService.listarDiagnosticos().subscribe(lista => {
      this.diagnosticos = lista;
      this.cargando = false;
    });
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  /** Carga en vivo los pacientes admitidos hoy (reserva en estado 'atendida'), para todas o una especialidad. */
  cargarPacientesAtendidos(): void {
    this.cargandoPacientes = true;
    this.reservaService.reservasEnRango(this.fechaValidacion, this.fechaValidacion).pipe(
      map(reservas => reservas
        .filter(r =>
          (!this.especialidadId || mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId)) &&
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
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—'
    };
  }

  /** Selecciona un paciente del listado y abre el formulario de consulta para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.atencionEspecialidadId = item.reserva.rsr_especialidad_id;
    this.cargarEstadoAfiliadoContexto(item.paciente.id);
    this.prepararFicha(item);
    this.vista = 'formulario';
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
  private prepararFicha(item: PacienteAtendido): void {
    const codigo = codigoEspecialidad(this.especialidades, item.reserva.rsr_especialidad_id);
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
    this.cargarContextoFicha(item);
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
    if (!this.paciente?.id || !this.paciente?.derechosVigentes) {
      this.toastService.error('Para pasar a Consulta Médica el paciente debe estar verificado en Afiliaciones con derechos vigentes.');
      return;
    }
    this.clinicoService.crearNotaConsulta({
      pacienteId: this.paciente.id,
      reservaId: this.paciente?.reservaId ?? null,
      subjetivo: this.form.subjetivo,
      objetivo: this.form.objetivo,
      analisis: this.form.analisis,
      plan: this.form.plan,
      diagnosticoId: this.form.diagnosticoId,
      diagnosticoTipo: this.form.diagnosticoTipo,
      indicaciones: this.form.indicaciones
    }).subscribe({
      next: nota => {
        this.guardado = true;
        this.toastService.exito('Nota de consulta guardada correctamente.');
        if (this.codigoEspecialidad) this.guardarFicha(nota.id);
        // Consulta guardada = atención cerrada: si el paciente vino de una reserva del
        // worklist, se refleja el cambio para que el dashboard deje de listarla como pendiente.
        if (this.paciente?.reservaId != null) {
          this.reservaService.actualizarEstado(this.paciente.reservaId, 'atendida').subscribe({
            error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.')
          });
        }
      },
      error: err => {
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
    this.guardado = false;
    this.fichaDatos = {};
    this.fichaInicial = '{}';
    this.camposFaltantes = [];
    this.avisoFaltantesEnviado = false;
    this.procesandoVoz = false;
  }

  continuarAPrescripcion(): void {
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

  irALaboratorio(): void {
    this.router.navigate(['/consulta-externa/laboratorio']);
  }

  irAAdmisionAfiliados(): void {
    this.router.navigate(['/consulta-externa/admision'], { queryParams: { tab: 'afiliados' } });
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate(['/consulta-externa/dashboard']);
  }
}
