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
import { ActivatedRoute } from '@angular/router';
import { combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { ConsultorExterno, Interconsulta } from '../../../core/models/clinico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { ConsultaExternaService } from '../../../core/services/consulta-externa.service';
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
  tipo: 'titular' | 'beneficiario';
  consultorioNombre: string;
}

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
  interconsultas: Interconsulta[] = [];
  cargando = true;
  vista: 'listado' | 'consultores' | 'seleccion-paciente' | 'detalle' | 'nuevo' = 'listado';
  enviada = false;
  ultimaCreada: Interconsulta | null = null;
  generandoPdf = false;
  visorPdf: VisorPdfDocumento | null = null;

  form = {
    tipoDerivacion: 'INTERNA' as 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA',
    especialidadOrigenId: null as number | null,
    especialidadId: null as number | null,
    consultorExternoId: null as number | null,
    destinoTransferencia: '',
    tipoAtencionDm11: 'VALORACION' as 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA',
    lugarFunciones: 'LA PAZ',
    motivo: '',
    documentosAdjuntos: 'Resumen de Historia Clínica',
    urgente: false
  };

  readonly chipsDocumentos = [
    'Resumen de Historia Clínica',
    'Resultados de Laboratorio',
    'Placa / Imagenología',
    'Carnet de Afiliado y Boleta de Derivación'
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

  especialidadAdmisionId: number | null = null;
  readonly fechaValidacion = this.hoy();
  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  constructor(
    private medicoService: MedicoService,
    private pacienteContexto: PacienteContextoService,
    private interconsultaService: InterconsultaService,
    private consultaExternaSrv: ConsultaExternaService,
    private padron: PadronService,
    private reservaService: ReservaService,
    private authService: AuthService,
    private toastService: ToastService,
    private route: ActivatedRoute,
    private sanitizer: DomSanitizer
  ) {}

  ngOnDestroy(): void {
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    const qp = this.route.snapshot.queryParamMap;
    const tabParam = qp.get('tab');
    const abrirNuevoParam = qp.get('nuevo');
    const modoParam = qp.get('modo');
    const origenParam = qp.get('origen');

    combineLatest([
      this.medicoService.listarEspecialidades(),
      this.interconsultaService.listarInterconsultas(),
      this.consultaExternaSrv.listarConsultoresExternos().pipe(catchError(() => of([] as ConsultorExterno[])))
    ]).subscribe(([especialidades, interconsultas, consultores]) => {
      this.especialidades = especialidades;
      this.interconsultas = interconsultas;
      this.consultoresExternos = consultores;
      this.cargando = false;

      if (tabParam === 'consultores') {
        this.vista = 'consultores';
      } else if (abrirNuevoParam === '1') {
        this.abrirNuevo();
        if (origenParam && Number(origenParam) > 0) {
          this.form.especialidadOrigenId = Number(origenParam);
        } else if (this.paciente?.especialidadId) {
          this.form.especialidadOrigenId = this.paciente.especialidadId;
        }
        if ((modoParam === 'EXTERNA' || modoParam === 'TRANSFERENCIA') && this.puedeElegirDerivacionExterna) {
          this.form.tipoDerivacion = modoParam;
          if (modoParam === 'TRANSFERENCIA') {
            this.form.tipoAtencionDm11 = 'TRANSFERENCIA';
          }
        }
      }
    });

    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });
  }

  get especialidadOrigenSeleccionada(): Especialidad | null {
    return this.especialidades.find(e => e.spc_id === this.form.especialidadOrigenId) ?? null;
  }

  get origenEsMedicinaGeneral(): boolean {
    return esMedicinaGeneralEsp(this.especialidadOrigenSeleccionada);
  }

  get puedeElegirDerivacionExterna(): boolean {
    return puedeDerivarAExterno(this.especialidadOrigenSeleccionada);
  }

  get especialidadesDestinoFiltradas(): Especialidad[] {
    return especialidadesDestinoPermitidas(
      this.especialidadesSelector,
      this.especialidadOrigenSeleccionada,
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
      this.form.documentosAdjuntos = 'Resumen de Historia Clínica + File / Carpeta Base + Placas / Laboratorios';
    } else if (this.form.tipoAtencionDm11 === 'TRANSFERENCIA') {
      this.form.tipoAtencionDm11 = 'VALORACION';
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
    if (!this.form.motivo.trim() || this.form.motivo.startsWith('VALORACIÓN POR ESPECIALIDAD') || this.form.motivo.startsWith('CONTROL POR ESPECIALIDAD')) {
      this.form.motivo = this.form.tipoAtencionDm11 === 'CONTROL'
        ? `CONTROL POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`
        : `VALORACIÓN POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    }
  }

  alCambiarTipoAtencionDm11(): void {
    const c = this.consultorSeleccionado;
    if (!c) return;
    if (this.form.tipoAtencionDm11 === 'CONTROL') {
      this.form.motivo = `CONTROL POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    } else if (this.form.tipoAtencionDm11 === 'VALORACION') {
      this.form.motivo = `VALORACIÓN POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    }
  }

  agregarDocumentoChip(docTexto: string): void {
    const actual = (this.form.documentosAdjuntos || '').trim();
    if (actual.toLowerCase().includes(docTexto.toLowerCase())) return;
    this.form.documentosAdjuntos = actual ? `${actual}; ${docTexto}` : docTexto;
  }

  abrirNuevo(): void {
    this.ultimaCreada = null;
    this.form = {
      tipoDerivacion: 'INTERNA',
      especialidadOrigenId: this.paciente?.especialidadId ?? null,
      especialidadId: null,
      consultorExternoId: null,
      destinoTransferencia: '',
      tipoAtencionDm11: 'VALORACION',
      lugarFunciones: 'LA PAZ',
      motivo: '',
      documentosAdjuntos: 'Resumen de Historia Clínica',
      urgente: false
    };
    this.enviada = false;

    if (this.pacienteContexto.pacienteActual) {
      this.paciente = this.pacienteContexto.pacienteActual;
      this.form.especialidadOrigenId = this.paciente.especialidadId ?? this.defaultMedicinaGeneralId();
      this.vista = 'nuevo';
      return;
    }
    this.especialidadAdmisionId = null;
    this.pacientesAtendidos = [];
    this.vista = 'seleccion-paciente';
  }

  private defaultMedicinaGeneralId(): number | null {
    const mg = this.especialidadesSelector.find(e => e.spc_codigo === 'MG' || e.spc_nombre.toLowerCase().includes('medicina general'));
    return mg?.spc_id ?? null;
  }

  onEspecialidadAdmisionChange(): void {
    this.cargarPacientesAtendidos();
  }

  private cargarPacientesAtendidos(): void {
    if (!this.especialidadAdmisionId) {
      this.pacientesAtendidos = [];
      return;
    }
    this.cargandoPacientes = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadAdmisionId) &&
          r.rsr_fecha === this.fechaValidacion &&
          r.rsr_estado === 'atendida'
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (PacienteAtendido | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearPaciente(r, p)),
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

  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.form.especialidadOrigenId = item.reserva.rsr_especialidad_id;
    this.vista = 'nuevo';
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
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
    if (!this.form.especialidadId || !this.form.motivo.trim()) return;

    const usuario = this.authService.obtenerUsuarioActual();
    this.interconsultaService.crear({
      itc_paciente_id: this.paciente.id,
      itc_reserva_id: this.paciente.reservaId ?? null,
      itc_paciente_nombre: this.paciente.nombreCompleto,
      itc_medico_solicitante: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      itc_especialidad_id: this.form.especialidadId,
      itc_especialidad_origen_id: this.form.especialidadOrigenId,
      itc_tipo_derivacion: this.form.tipoDerivacion,
      itc_consultor_externo_id: this.form.tipoDerivacion === 'INTERNA' ? null : this.form.consultorExternoId,
      itc_destino_transferencia: this.form.tipoDerivacion === 'TRANSFERENCIA' ? (this.form.destinoTransferencia.trim() || undefined) : undefined,
      itc_tipo_atencion_dm11: this.form.tipoDerivacion === 'TRANSFERENCIA' ? 'TRANSFERENCIA' : this.form.tipoAtencionDm11,
      itc_lugar_funciones: this.form.lugarFunciones,
      itc_documentos_adjuntos: this.form.documentosAdjuntos.trim() || undefined,
      itc_motivo: this.form.motivo.trim(),
      itc_urgente: this.form.urgente
    }).subscribe({
      next: creada => {
        this.ultimaCreada = creada;
        this.enviada = true;
        this.toastService.exito('Derivación registrada correctamente.');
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
    return ({ pendiente: 'warning', aceptada: 'primary', rechazada: 'danger', resuelta: 'success' } as any)[estado] ?? 'medium';
  }

  iconoEstado(estado: string): string {
    return ({ pendiente: 'time-outline', aceptada: 'checkmark-circle-outline', rechazada: 'close-circle-outline', resuelta: 'checkmark-done-outline' } as any)[estado] ?? 'ellipse-outline';
  }

  etiquetaTipoDerivacion(tipo?: string | null): string {
    if (tipo === 'TRANSFERENCIA') return 'Transferencia Externa';
    if (tipo === 'EXTERNA') return 'Consultor Externo';
    return 'Interna Policlínico';
  }

  etiquetaPdfDerivacion(tipo?: string | null, compact = false): string {
    if (tipo === 'TRANSFERENCIA') return compact ? 'Transferencia PDF' : 'Hoja de Transferencia (PDF)';
    if (tipo === 'EXTERNA') return compact ? 'Form. DM-11 PDF' : 'Form. DM-11 (PDF)';
    return compact ? 'Boleta PDF' : 'Boleta Interna (PDF)';
  }

  etiquetaEstado(estado: string): string {
    return ({ pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada', resuelta: 'Resuelta' } as any)[estado] ?? estado;
  }
}
