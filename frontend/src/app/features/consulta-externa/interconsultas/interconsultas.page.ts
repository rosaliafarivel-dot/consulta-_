import { especialidadesUnicas, mismaEspecialidad } from '../../../core/utils/especialidades.util';
import {
  VisorPdfDocumento,
  abrirVisorEnPestana,
  crearVisorPdf,
  descargarVisorPdf,
  revocarVisorPdf,
} from '../../../core/utils/pdf-visor.util';
import {
  esMedicinaGeneralEsp,
  especialidadesDestinoPermitidas,
  puedeDerivarAExterno
} from '../../../core/utils/derivaciones-consulta.util';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, forkJoin, of, Subscription } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Especialidad, Consultorio, Medico } from '../../../core/models/medico.model';
import { ConsultorExterno, Diagnostico, Interconsulta } from '../../../core/models/clinico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { ClinicoService } from '../../../core/services/clinico.service';
import { MedicoService } from '../../../core/services/medico.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { ConsultaExternaService, EstadoAfiliadoConsulta } from '../../../core/services/consulta-externa.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { PadronService } from '../../../core/services/padron.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  matricula: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
  consultorioNombre: string;
  diagnosticoResumen: string;
}

export const MOTIVOS_NORMATIVOS_DERIVACION = [
  'Falta de especialidad en la Caja',
  'Falta de equipamiento',
  'Capacidad resolutiva / Complejidad',
] as const;

export type PrestacionDm11 = 'CONSULTA_EXTERNA' | 'CONSULTA_ESTUDIOS' | 'PROCEDIMIENTO' | 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA';

@Component({
  standalone: false,
  selector: 'app-interconsultas',
  templateUrl: './interconsultas.page.html',
  styleUrls: ['./interconsultas.page.scss']
})
export class InterconsultasPage implements OnInit, OnDestroy {
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  consultoresExternos: ConsultorExterno[] = [];
  medicosInternos: Medico[] = [];
  diagnosticosMapa = new Map<number, Diagnostico>();
  interconsultas: Interconsulta[] = [];
  cargando = true;
  vista: 'listado' | 'consultores' | 'seleccion-paciente' | 'detalle' | 'nuevo' = 'listado';
  enviada = false;
  ultimaCreada: Interconsulta | null = null;
  generandoPdf = false;
  visorPdf: VisorPdfDocumento | null = null;

  readonly motivosNormativos = MOTIVOS_NORMATIVOS_DERIVACION;

  // Filtros del listado unificado
  filtroTipoListado: 'TODOS' | 'INTERNA' | 'EXTERNA' = 'TODOS';
  filtroEstadoListado: 'TODOS' | 'en_curso' | 'atendidos' = 'TODOS';
  filtroTextoListado = '';

  // Estado y diagnóstico previo del paciente seleccionado
  estadoAfiliado: EstadoAfiliadoConsulta | null = null;
  cargandoDiagnosticoPrevio = false;
  desdeAdmision = false;
  private motivoAutogeneradoDiagnostico = false;
  private estadoAfiliadoSub?: Subscription;

  form = {
    tipoDerivacion: 'INTERNA' as 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA',
    motivoNormativo: 'Falta de especialidad en la Caja',
    especialidadOrigenId: null as number | null,
    especialidadId: null as number | null,
    consultorExternoId: null as number | null,
    destinoTransferencia: '',
    medicoSolicitante: '',
    tipoAtencionDm11: 'CONSULTA_EXTERNA' as PrestacionDm11,
    lugarFunciones: 'LA PAZ',
    motivo: '',
    documentosAdjuntos: 'Form. DM-11 + Resumen de Historia Clínica + Carnet de Asegurado',
    urgente: false
  };

  readonly chipsDocumentos = [
    'Resumen de Historia Clínica',
    'Resultados de Laboratorio',
    'Placa / Imagenología',
    'Form. DM-11 + Carnet de Asegurado'
  ];

  paciente: PacienteContexto | null = null;

  seleccionada: Interconsulta | null = null;
  formGestion = { estado: 'pendiente' as Interconsulta['itc_estado'], respuesta: '' };
  gestionGuardada = false;

  // Alta de nuevo consultor externo asociado
  mostrarFormConsultor = false;
  guardandoConsultor = false;
  nuevoConsultor = {
    cst_nombre_completo: '',
    cst_especialidad_nombre: '',
    cst_direccion: '',
    cst_edificio: '',
    cst_piso_oficina: '',
    cst_telefono: '',
    cst_horarios: '',
    cst_atencion_policlinico: false,
  };

  // Selección inicial de paciente (TODAS por defecto + búsqueda directa en Afiliaciones)
  especialidadAdmisionId: number | 'TODAS' = 'TODAS';
  readonly fechaValidacion = this.hoy();
  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  terminoAsegurado = '';
  aseguradosPadron: Paciente[] = [];
  buscandoPadron = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  constructor(
    private medicoService: MedicoService,
    private clinicoService: ClinicoService,
    private pacienteContexto: PacienteContextoService,
    private interconsultaService: InterconsultaService,
    private consultaExternaSrv: ConsultaExternaService,
    private padron: PadronService,
    private reservaService: ReservaService,
    private authService: AuthService,
    private toastService: ToastService,
    private route: ActivatedRoute,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnDestroy(): void {
    this.estadoAfiliadoSub?.unsubscribe();
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    combineLatest([
      this.medicoService.listarEspecialidades(),
      this.interconsultaService.listarInterconsultas(),
      this.consultaExternaSrv.listarConsultoresExternos().pipe(catchError(() => of([] as ConsultorExterno[]))),
      this.clinicoService.listarDiagnosticos().pipe(catchError(() => of([] as Diagnostico[]))),
    ]).subscribe(([especialidades, interconsultas, consultores, diagnosticos]) => {
      this.especialidades = especialidades;
      this.interconsultas = interconsultas;
      this.consultoresExternos = consultores;
      this.diagnosticosMapa = new Map(diagnosticos.map(d => [d.dgn_id, d]));
      this.cargando = false;
      this.aplicarContextoQueryParams();
    });

    this.medicoService.listarMedicos().pipe(catchError(() => of([] as Medico[]))).subscribe(lista => {
      this.medicosInternos = lista;
    });
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });
  }

  ionViewWillEnter(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    if (!this.cargando) {
      this.aplicarContextoQueryParams();
    }
  }

  private aplicarContextoQueryParams(): void {
    const qp = this.route.snapshot.queryParamMap;
    const tabParam = qp.get('tab');
    const tipoParam = qp.get('tipo');
    const abrirNuevoParam = qp.get('nuevo');
    const modoParam = qp.get('modo');
    const origenParam = qp.get('origen');
    this.desdeAdmision = qp.get('origenAdmision') === '1';

    if (tabParam === 'consultores') {
      this.vista = 'consultores';
      return;
    }

    if (tipoParam === 'EXTERNA' || tipoParam === 'INTERNA' || tipoParam === 'TODOS') {
      this.filtroTipoListado = tipoParam;
      if (abrirNuevoParam !== '1') {
        this.vista = 'listado';
      }
    }

    if (abrirNuevoParam === '1') {
      this.abrirNuevo(this.desdeAdmision);
      if (origenParam && Number(origenParam) > 0) {
        this.form.especialidadOrigenId = Number(origenParam);
      } else if (this.paciente?.especialidadId) {
        this.form.especialidadOrigenId = this.paciente.especialidadId;
      }
      if (modoParam === 'EXTERNA' || modoParam === 'TRANSFERENCIA') {
        if (this.desdeAdmision || this.puedeElegirDerivacionExterna) {
          this.form.tipoDerivacion = modoParam;
          if (modoParam === 'TRANSFERENCIA') {
            this.form.tipoAtencionDm11 = 'TRANSFERENCIA';
            this.form.documentosAdjuntos = 'Hoja de Transferencia Médica + Historia Base + Estudios/Placas';
          } else {
            this.form.tipoAtencionDm11 = 'CONSULTA_EXTERNA';
            this.form.documentosAdjuntos = 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas';
          }
        }
      }
    }
  }

  get interconsultasFiltradas(): Interconsulta[] {
    const q = this.filtroTextoListado.trim().toLowerCase();
    return this.interconsultas.filter(ic => {
      if (this.filtroTipoListado === 'INTERNA' && ic.itc_tipo_derivacion !== 'INTERNA' && ic.itc_tipo_derivacion != null) {
        return false;
      }
      if (this.filtroTipoListado === 'EXTERNA' && ic.itc_tipo_derivacion !== 'EXTERNA' && ic.itc_tipo_derivacion !== 'TRANSFERENCIA' && !ic.itc_numero_dm11) {
        return false;
      }
      const cerrada = ic.itc_estado === 'resuelta' || ic.itc_estado === 'rechazada';
      if (this.filtroEstadoListado === 'en_curso' && cerrada) return false;
      if (this.filtroEstadoListado === 'atendidos' && !cerrada) return false;
      if (!q) return true;
      const texto = [
        ic.itc_numero_dm11,
        ic.itc_codigo_derivacion,
        ic.itc_paciente_nombre,
        ic.itc_consultor_externo?.cst_nombre_completo,
        ic.itc_destino_transferencia,
        ic.itc_medico_solicitante,
        ic.itc_especialidad_nombre,
        ic.itc_motivo,
        this.nombreEspecialidad(ic.itc_especialidad_id),
      ].filter(Boolean).join(' ').toLowerCase();
      return texto.includes(q);
    });
  }

  get countExternas(): number {
    return this.interconsultas.filter(ic => ic.itc_tipo_derivacion === 'EXTERNA' || ic.itc_tipo_derivacion === 'TRANSFERENCIA' || Boolean(ic.itc_numero_dm11)).length;
  }

  get countInternas(): number {
    return this.interconsultas.length - this.countExternas;
  }

  volverAConsulta(): void {
    void this.router.navigate(['/consulta-externa/consulta']);
  }

  volverAAdmision(): void {
    void this.router.navigate(['/consulta-externa/admision']);
  }

  cambiarPaciente(): void {
    this.pacienteContexto.limpiar();
    this.paciente = null;
    this.estadoAfiliado = null;
    this.vista = 'seleccion-paciente';
    this.especialidadAdmisionId = 'TODAS';
    this.cargarPacientesAtendidos();
    this.buscarEnPadron();
  }

  get especialidadOrigenSeleccionada(): Especialidad | null {
    return this.especialidades.find(e => e.spc_id === this.form.especialidadOrigenId) ?? null;
  }

  get origenEsMedicinaGeneral(): boolean {
    return !this.desdeAdmision && esMedicinaGeneralEsp(this.especialidadOrigenSeleccionada);
  }

  get puedeElegirDerivacionExterna(): boolean {
    return this.desdeAdmision || puedeDerivarAExterno(this.especialidadOrigenSeleccionada);
  }

  get especialidadesDestinoFiltradas(): Especialidad[] {
    return especialidadesDestinoPermitidas(
      this.especialidadesSelector,
      this.desdeAdmision ? null : this.especialidadOrigenSeleccionada,
      this.form.tipoDerivacion
    );
  }

  get consultorSeleccionado(): ConsultorExterno | null {
    return this.consultoresExternos.find(c => c.cst_id === this.form.consultorExternoId) ?? null;
  }

  alCambiarOrigen(): void {
    if (this.origenEsMedicinaGeneral && (this.form.tipoDerivacion === 'EXTERNA' || this.form.tipoDerivacion === 'TRANSFERENCIA')) {
      this.form.tipoDerivacion = 'INTERNA';
      this.form.consultorExternoId = null;
      this.form.destinoTransferencia = '';
      this.form.especialidadId = null;
      this.toastService.advertencia('Medicina General solo puede derivar a especialidades internas del Policlínico.');
    } else if (this.form.especialidadId) {
      const permitida = this.especialidadesDestinoFiltradas.some(e => e.spc_id === this.form.especialidadId);
      if (!permitida) this.form.especialidadId = null;
    }
  }

  alCambiarTipoDerivacion(tipo: 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA'): void {
    if ((tipo === 'EXTERNA' || tipo === 'TRANSFERENCIA') && !this.puedeElegirDerivacionExterna) {
      this.toastService.advertencia('Medicina General no puede derivar directo a Consultores Externos o Transferencia; derive primero a Medicina Interna o Medicina Familiar.');
      this.form.tipoDerivacion = 'INTERNA';
      return;
    }
    this.form.tipoDerivacion = tipo;
    this.form.especialidadId = null;
    this.form.consultorExternoId = null;
    if (tipo === 'TRANSFERENCIA') {
      this.form.tipoAtencionDm11 = 'TRANSFERENCIA';
      this.form.documentosAdjuntos = 'Hoja de Transferencia Médica + Historia Base + Estudios/Placas';
    } else if (tipo === 'EXTERNA') {
      if (this.form.tipoAtencionDm11 === 'TRANSFERENCIA') {
        this.form.tipoAtencionDm11 = 'CONSULTA_EXTERNA';
      }
      this.form.destinoTransferencia = '';
      this.form.documentosAdjuntos = 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas';
    } else {
      this.form.tipoAtencionDm11 = 'CONSULTA_EXTERNA';
      this.form.destinoTransferencia = '';
      this.form.documentosAdjuntos = 'Resumen de Historia Clínica';
    }
  }

  alCambiarConsultorExterno(): void {
    const c = this.consultorSeleccionado;
    if (!c) return;
    if (c.cst_especialidad_id) {
      this.form.especialidadId = c.cst_especialidad_id;
    } else {
      const match = this.especialidadesSelector.find(
        e => e.spc_nombre.toLowerCase().includes(c.cst_especialidad_nombre.toLowerCase())
      );
      this.form.especialidadId = match?.spc_id ?? null;
    }
    if (!this.motivoAutogeneradoDiagnostico && !this.form.motivo.trim()) {
      this.form.motivo = `ATENCIÓN EXTERNA POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    }
  }

  agregarDocumentoChip(docTexto: string): void {
    const actual = (this.form.documentosAdjuntos || '').trim();
    if (actual.toLowerCase().includes(docTexto.toLowerCase())) return;
    this.form.documentosAdjuntos = actual ? `${actual}; ${docTexto}` : docTexto;
  }

  abrirNuevo(mantenerDesdeAdmision = false): void {
    this.ultimaCreada = null;
    this.desdeAdmision = mantenerDesdeAdmision;
    this.estadoAfiliado = null;
    this.motivoAutogeneradoDiagnostico = false;
    const usuario = this.authService.obtenerUsuarioActual();

    this.form = {
      tipoDerivacion: 'EXTERNA',
      motivoNormativo: 'Falta de especialidad en la Caja',
      especialidadOrigenId: this.paciente?.especialidadId ?? null,
      especialidadId: null,
      consultorExternoId: null,
      destinoTransferencia: '',
      medicoSolicitante: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}`.trim() : 'Médico Tratante',
      tipoAtencionDm11: 'CONSULTA_EXTERNA',
      lugarFunciones: 'LA PAZ',
      motivo: '',
      documentosAdjuntos: 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas',
      urgente: false
    };
    this.enviada = false;

    if (this.pacienteContexto.pacienteActual) {
      this.paciente = this.pacienteContexto.pacienteActual;
      this.form.especialidadOrigenId = this.paciente.especialidadId ?? (this.desdeAdmision ? this.defaultMedicinaInternaId() : this.defaultMedicinaGeneralId());
      if (!this.puedeElegirDerivacionExterna) {
        this.form.tipoDerivacion = 'INTERNA';
      }
      this.cargarDiagnosticoPrevioPaciente(this.paciente.id);
      this.vista = 'nuevo';
      return;
    }

    this.especialidadAdmisionId = 'TODAS';
    this.terminoAsegurado = '';
    this.vista = 'seleccion-paciente';
    this.cargarPacientesAtendidos();
    this.buscarEnPadron();
  }

  private cargarDiagnosticoPrevioPaciente(personaId: number): void {
    this.estadoAfiliadoSub?.unsubscribe();
    this.cargandoDiagnosticoPrevio = true;
    this.estadoAfiliadoSub = this.consultaExternaSrv.obtenerEstadoAfiliado(personaId).pipe(
      catchError(() => of(null))
    ).subscribe(est => {
      this.cargandoDiagnosticoPrevio = false;
      this.estadoAfiliado = est;
      const ult = est?.ultimaAtencionDiagnostico;
      if (!ult) return;

      const partes = [
        ult.diagnosticoCodigo && ult.diagnosticoNombre
          ? `DX CIE-10 ${ult.diagnosticoCodigo}: ${ult.diagnosticoNombre}`
          : (ult.diagnosticoNombre || ''),
        ult.analisis || '',
        ult.plan ? `Plan: ${ult.plan}` : '',
      ].filter(Boolean);

      if (partes.length > 0 && !this.form.motivo.trim()) {
        this.form.motivo = partes.join(' · ').slice(0, 380);
        this.motivoAutogeneradoDiagnostico = true;
      }
      if (!this.form.especialidadOrigenId && ult.especialidadId) {
        this.form.especialidadOrigenId = ult.especialidadId;
      }
      if (ult.medicoNombre) {
        this.form.medicoSolicitante = ult.medicoNombre;
      }
    });
  }

  private defaultMedicinaGeneralId(): number | null {
    const mg = this.especialidadesSelector.find(e => e.spc_codigo === 'MG' || e.spc_nombre.toLowerCase().includes('medicina general'));
    return mg?.spc_id ?? null;
  }

  private defaultMedicinaInternaId(): number | null {
    const mi = this.especialidadesSelector.find(e => e.spc_codigo === 'MI' || e.spc_nombre.toLowerCase().includes('medicina interna'));
    return mi?.spc_id ?? this.defaultMedicinaGeneralId();
  }

  buscarEnPadron(): void {
    const q = this.terminoAsegurado.trim();
    if (q.length === 1) {
      this.toastService.advertencia('Ingrese al menos 2 caracteres (o deje vacío para listar los primeros 10).');
      return;
    }
    this.buscandoPadron = true;
    this.padron.buscarPacientes({
      ...(q.length >= 2 ? { q } : {}),
      derechosVigentes: true,
      limit: 10,
    }).subscribe({
      next: res => {
        this.aseguradosPadron = res.items;
        this.buscandoPadron = false;
      },
      error: () => {
        this.aseguradosPadron = [];
        this.buscandoPadron = false;
        this.toastService.error('No se pudo consultar Afiliaciones.');
      }
    });
  }

  seleccionarAseguradoPadron(p: Paciente): void {
    this.pacienteContexto.establecerDesdePaciente(p);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.desdeAdmision = true;
    this.form.tipoDerivacion = 'EXTERNA';
    this.form.tipoAtencionDm11 = 'CONSULTA_EXTERNA';
    this.form.especialidadOrigenId = this.defaultMedicinaInternaId();
    this.cargarDiagnosticoPrevioPaciente(p.id);
    this.vista = 'nuevo';
  }

  onEspecialidadAdmisionChange(): void {
    this.cargarPacientesAtendidos();
  }

  cargarPacientesAtendidos(): void {
    this.cargandoPacientes = true;
    this.reservaService.reservasEnRango(this.fechaValidacion, this.fechaValidacion, { estado: 'confirmada,atendida' }).pipe(
      map(reservas => reservas
        .filter(r =>
          this.especialidadAdmisionId === 'TODAS' ||
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadAdmisionId)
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
          notas: this.clinicoService.listarNotasConsulta({ reservaIds }).pipe(catchError(() => of([]))),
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
    ).subscribe({
      next: filas => {
        this.pacientesAtendidos = filas;
        this.cargandoPacientes = false;
      },
      error: () => {
        this.pacientesAtendidos = [];
        this.cargandoPacientes = false;
      }
    });
  }

  private mapearPaciente(r: Reserva, p: Paciente, notas: Array<{ diagnosticoId?: number | null; analisis?: string | null }> = []): PacienteAtendido {
    const notaConDiag = notas.find(n => n.diagnosticoId != null || n.analisis);
    let diagTexto = 'Sin diagnóstico registrado';
    if (notaConDiag?.diagnosticoId != null) {
      const diag = this.diagnosticosMapa.get(notaConDiag.diagnosticoId);
      diagTexto = diag ? `${diag.dgn_codigo_cie10} — ${diag.dgn_nombre}` : `CIE-10 #${notaConDiag.diagnosticoId}`;
    } else if (notaConDiag?.analisis) {
      diagTexto = notaConDiag.analisis;
    }

    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      matricula: p.matricula || 'Sin matrícula',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      diagnosticoResumen: diagTexto,
    };
  }

  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    const esMg = esMedicinaGeneralEsp(this.especialidades.find(e => e.spc_id === item.reserva.rsr_especialidad_id));
    this.desdeAdmision = !esMg;
    this.form.especialidadOrigenId = item.reserva.rsr_especialidad_id;
    this.form.tipoDerivacion = esMg ? 'INTERNA' : 'EXTERNA';
    this.cargarDiagnosticoPrevioPaciente(item.paciente.id);
    this.vista = 'nuevo';
  }

  private hoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  enviar(): void {
    if (!this.paciente?.id || !this.paciente?.derechosVigentes) {
      this.toastService.error('Toda derivación requiere un paciente verificado en Afiliaciones con derechos vigentes.');
      return;
    }
    if (this.form.tipoDerivacion === 'EXTERNA' && !this.form.consultorExternoId) {
      this.toastService.error('Seleccione el Consultor Externo Asociado.');
      return;
    }
    if (this.form.tipoDerivacion === 'TRANSFERENCIA' && !this.form.destinoTransferencia.trim() && !this.form.consultorExternoId) {
      this.toastService.error('Indique el Hospital o Centro Médico Externo de destino para la Transferencia.');
      return;
    }
    if ((this.form.tipoDerivacion === 'INTERNA' && !this.form.especialidadId) || !this.form.motivo.trim()) {
      this.toastService.advertencia('Completa la especialidad destino y la justificación clínica.');
      return;
    }

    const usuario = this.authService.obtenerUsuarioActual();
    const medicoSolicitante = this.form.medicoSolicitante.trim()
      || (usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico');

    const motivoBase = this.form.motivo.trim();
    const motivoFinal = (this.form.tipoDerivacion !== 'INTERNA' && this.form.motivoNormativo && !motivoBase.includes(this.form.motivoNormativo))
      ? `[${this.form.motivoNormativo}] ${motivoBase}`
      : motivoBase;

    if (this.desdeAdmision && this.form.tipoDerivacion !== 'INTERNA') {
      this.consultaExternaSrv.emitirSolicitudDm11({
        personaId: this.paciente.id,
        tipoDerivacion: this.form.tipoDerivacion,
        consultorExternoId: this.form.consultorExternoId,
        destinoTransferencia: this.form.tipoDerivacion === 'TRANSFERENCIA'
          ? (this.form.destinoTransferencia.trim() || undefined)
          : undefined,
        especialidadDestinoId: this.form.especialidadId,
        especialidadOrigenId: this.form.especialidadOrigenId,
        medicoSolicitante,
        tipoAtencionDm11: this.form.tipoDerivacion === 'TRANSFERENCIA' ? 'TRANSFERENCIA' : this.form.tipoAtencionDm11,
        motivo: motivoFinal,
        lugarFunciones: this.form.lugarFunciones,
        documentosAdjuntos: this.form.documentosAdjuntos.trim() || undefined,
        carnetRetenido: false,
        urgente: this.form.urgente,
      }).subscribe({
        next: res => {
          this.ultimaCreada = res.interconsulta;
          this.enviada = true;
          this.interconsultaService.recargarInterconsultas().pipe(catchError(() => of([] as Interconsulta[]))).subscribe();
          this.toastService.exito(`Derivación ${res.interconsulta.itc_numero_dm11 || res.interconsulta.itc_codigo_derivacion || ''} emitida.`);
        },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo emitir el documento externo.')
      });
      return;
    }

    if (!this.form.especialidadId) {
      this.toastService.error('Debe seleccionar la especialidad de destino.');
      return;
    }

    this.interconsultaService.crear({
      itc_paciente_id: this.paciente.id,
      itc_reserva_id: this.paciente.reservaId ?? null,
      itc_paciente_nombre: this.paciente.nombreCompleto,
      itc_medico_solicitante: medicoSolicitante,
      itc_especialidad_id: this.form.especialidadId,
      itc_especialidad_origen_id: this.form.especialidadOrigenId,
      itc_tipo_derivacion: this.form.tipoDerivacion,
      itc_consultor_externo_id: this.form.tipoDerivacion === 'INTERNA' ? null : this.form.consultorExternoId,
      itc_destino_transferencia: this.form.tipoDerivacion === 'TRANSFERENCIA' ? (this.form.destinoTransferencia.trim() || undefined) : undefined,
      itc_tipo_atencion_dm11: this.form.tipoDerivacion === 'TRANSFERENCIA' ? 'TRANSFERENCIA' : this.form.tipoAtencionDm11,
      itc_lugar_funciones: this.form.lugarFunciones,
      itc_documentos_adjuntos: this.form.documentosAdjuntos.trim() || undefined,
      itc_motivo: motivoFinal,
      itc_urgente: this.form.urgente
    }).subscribe({
      next: creada => {
        this.ultimaCreada = creada;
        this.enviada = true;
        this.toastService.exito(`Derivación ${creada.itc_numero_dm11 || creada.itc_codigo_derivacion || ''} registrada.`);
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la derivación.')
    });
  }

  descargarHojaDerivacion(interconsultaId: number): void {
    if (!interconsultaId || this.generandoPdf) return;
    this.generandoPdf = true;
    this.interconsultaService.descargarHojaDerivacionPdf(interconsultaId).subscribe({
      next: resp => {
        this.generandoPdf = false;
        const blob = resp.body;
        if (!blob) return;
        const ic = this.interconsultas.find(i => i.itc_id === interconsultaId) ?? this.seleccionada ?? this.ultimaCreada;
        const codigo = ic?.itc_numero_dm11 || ic?.itc_codigo_derivacion || `Derivacion_${interconsultaId}`;
        const titulo = `${this.etiquetaPdfDerivacion(ic?.itc_tipo_derivacion)} — ${codigo}`;
        revocarVisorPdf(this.visorPdf);
        this.visorPdf = crearVisorPdf(this.sanitizer, blob, titulo, `${codigo}.pdf`);
      },
      error: err => {
        this.generandoPdf = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo generar la Hoja de Derivación PDF.');
      }
    });
  }

  cerrarVisorPdf(): void {
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = null;
  }

  descargarPdfActual(): void {
    descargarVisorPdf(this.visorPdf);
  }

  abrirPdfNuevaPestana(): void {
    abrirVisorEnPestana(this.visorPdf);
  }

  guardarConsultorExterno(): void {
    if (!this.nuevoConsultor.cst_nombre_completo.trim() || !this.nuevoConsultor.cst_especialidad_nombre.trim() || !this.nuevoConsultor.cst_direccion.trim()) {
      this.toastService.advertencia('Nombre del doctor, especialidad y dirección son obligatorios.');
      return;
    }
    this.guardandoConsultor = true;
    this.consultaExternaSrv.crearConsultorExterno(this.nuevoConsultor).subscribe({
      next: creado => {
        this.consultoresExternos = [...this.consultoresExternos, creado];
        this.guardandoConsultor = false;
        this.mostrarFormConsultor = false;
        this.nuevoConsultor = {
          cst_nombre_completo: '', cst_especialidad_nombre: '', cst_direccion: '',
          cst_edificio: '', cst_piso_oficina: '', cst_telefono: '', cst_horarios: '', cst_atencion_policlinico: false
        };
        this.toastService.exito('Consultor externo agregado al catálogo.');
      },
      error: err => {
        this.guardandoConsultor = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo agregar el consultor externo.');
      }
    });
  }

  verDetalle(ic: Interconsulta): void {
    this.seleccionada = ic;
    this.formGestion = { estado: ic.itc_estado, respuesta: ic.itc_respuesta ?? '' };
    this.gestionGuardada = false;
    this.vista = 'detalle';
  }

  guardarGestion(): void {
    if (!this.seleccionada) return;
    this.interconsultaService.actualizarGestion(this.seleccionada.itc_id, this.formGestion.estado, this.formGestion.respuesta)
      .subscribe({
        next: actualizada => {
          this.seleccionada = actualizada;
          this.gestionGuardada = true;
        },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la gestión')
      });
  }

  volver(): void {
    this.vista = 'listado';
    this.enviada = false;
    this.ultimaCreada = null;
    this.seleccionada = null;
    this.gestionGuardada = false;
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  colorEstado(estado: string): string {
    return ({ pendiente: 'warning', aceptada: 'primary', rechazada: 'danger', resuelta: 'success' } as Record<string, string>)[estado] ?? 'medium';
  }

  iconoEstado(estado: string): string {
    return ({ pendiente: 'time-outline', aceptada: 'checkmark-circle-outline', rechazada: 'close-circle-outline', resuelta: 'checkmark-done-outline' } as Record<string, string>)[estado] ?? 'ellipse-outline';
  }

  etiquetaTipoDerivacion(tipo?: string | null): string {
    if (tipo === 'TRANSFERENCIA') return 'Transferencia Externa';
    if (tipo === 'EXTERNA') return 'Form. DM-11 / Consultor Externo';
    return 'Interna Policlínico';
  }

  etiquetaPdfDerivacion(tipo?: string | null, compact = false): string {
    if (tipo === 'TRANSFERENCIA') return compact ? 'Transferencia PDF' : 'Hoja de Transferencia (PDF)';
    if (tipo === 'EXTERNA') return compact ? 'Form. DM-11 PDF' : 'Form. DM-11 (PDF)';
    return compact ? 'Boleta PDF' : 'Boleta Interna (PDF)';
  }

  etiquetaEstado(estado: string): string {
    return ({ pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada', resuelta: 'Resuelta' } as Record<string, string>)[estado] ?? estado;
  }
}
