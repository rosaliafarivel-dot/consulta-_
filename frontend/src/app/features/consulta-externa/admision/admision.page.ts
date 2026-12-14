import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import {
  VisorPdfDocumento,
  abrirVisorEnPestana,
  crearVisorPdf,
  descargarVisorPdf,
  revocarVisorPdf,
} from '../../../core/utils/pdf-visor.util';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { forkJoin, of, Subscription } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Baja, Paciente } from '../../../core/models/persona.model';
import { Especialidad, Consultorio, Medico } from '../../../core/models/medico.model';
import { CarpetaGarantiaCarnet, ConsultorExterno, Interconsulta } from '../../../core/models/clinico.model';
import { Reserva } from '../../../core/models/reserva.model';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultaExternaService, EstadoAfiliadoConsulta } from '../../../core/services/consulta-externa.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';

interface FichaHoy {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
  consultorioNombre: string;
  habilitada: boolean;
}

interface DoctorSolicitanteOpcion {
  clave: string;
  nombre: string;
  especialidadId: number | null;
  especialidadNombre: string;
}

interface DesafiliadoHistorialItem {
  personaId: number;
  nombreCompleto: string;
  ci: string;
  matricula: string | null;
  tipo: string;
  empresaNombre: string | null;
  causal: string;
  atencionesResumen: string;
  fechaBaja: string | null;
  estadoEtiqueta: string;
  enCesantia: boolean;
  paciente?: Paciente;
}

@Component({
  standalone: false,
  selector: 'app-admision',
  templateUrl: './admision.page.html',
  styleUrls: ['./admision.page.scss']
})
export class AdmisionPage implements OnInit, OnDestroy {
  tabActiva: 'afiliados' | 'fichas' | 'garantias' | 'dm11' = 'afiliados';

  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | null = null;
  especialidadDirectaId: number | null = null;
  cargandoEspecialidades = true;

  readonly fechaValidacion = this.hoy();

  // Tab Fichas del día
  fichasHoy: FichaHoy[] = [];
  cargandoFichas = false;
  private consultoriosMapa = new Map<number, Consultorio>();
  persona: Paciente | null = null;
  reservaHoy: Reserva | null = null;

  // Tab Afiliaciones (Paso 1) & Carpeta / Carnet en garantía
  terminoAfiliado = '';
  filtroRolAfiliado: 'BENEFICIARIO' | 'TODOS' | 'TITULAR' | 'DESAFILIADOS' = 'BENEFICIARIO';
  buscandoAfiliados = false;
  resultadosAfiliados: Paciente[] = [];
  resultadosDesafiliados: DesafiliadoHistorialItem[] = [];
  afiliadoSeleccionado: Paciente | null = null;
  estadoAfiliado: EstadoAfiliadoConsulta | null = null;
  cargandoEstadoAfiliado = false;

  entregarFichaClinica = true;
  carnetRetenido = false;
  numeroCarnetGarantia = '';
  fileEntregadoDetalle = 'Historia Clínica Base + Ficha Médica';
  observacionesCarpeta = '';

  // Tab Carnets en garantía / Archivo y Retorno (plazo 15 días)
  carpetasGarantia: CarpetaGarantiaCarnet[] = [];
  cargandoGarantias = false;
  subTabGarantias: 'pendientes' | 'atendidos' = 'pendientes';
  filtroGarantiaTexto = '';
  soloCarnetsRetenidos = true;
  carpetaParaDevolucion: CarpetaGarantiaCarnet | null = null;
  retornoFileDevuelto = true;
  retornoInformeRecibido = '';
  retornoObservaciones = '';
  confirmandoDevolucion = false;
  descargandoComprobante = false;

  // Tab Emitir Form. DM-11 / Hoja de Transferencia (Caja / Admisiones)
  consultoresExternos: ConsultorExterno[] = [];
  medicosInternos: Medico[] = [];
  doctoresSolicitantes: DoctorSolicitanteOpcion[] = [];
  dm11DoctorSeleccionadoClave = '';
  derivacionesExternasDm11: Interconsulta[] = [];
  cargandoDerivacionesDm11 = false;
  subTabDm11: 'en_curso' | 'atendidos' = 'en_curso';
  mostrandoFormularioDm11 = false;
  filtroDm11Texto = '';
  private dm11Sub?: Subscription;
  dm11Form = {
    tipoDerivacion: 'EXTERNA' as 'EXTERNA' | 'TRANSFERENCIA',
    consultorExternoId: null as number | null,
    destinoTransferencia: '',
    especialidadOrigenId: null as number | null,
    medicoSolicitante: '',
    tipoAtencionDm11: 'VALORACION' as 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA',
    motivo: '',
    lugarFunciones: 'LA PAZ',
    documentosAdjuntos: 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas',
    fileEntregadoDetalle: 'Historia Clínica Base + Estudios / Placas',
    carnetRetenido: true,
    numeroDocumentoCarnet: '',
    urgente: false,
  };
  emitiendoDm11 = false;
  ultimoDm11Emitido: { id: number; numero: string; consultorNombre: string; tipoDerivacion: 'EXTERNA' | 'TRANSFERENCIA' } | null = null;
  visorPdf: VisorPdfDocumento | null = null;

  admitiendo = false;
  admitido = false;

  constructor(
    private medicoService: MedicoService,
    private padron: PadronService,
    private consultaExternaSrv: ConsultaExternaService,
    private interconsultaService: InterconsultaService,
    private authService: AuthService,
    private contexto: PacienteContextoService,
    private reservaService: ReservaService,
    private toastService: ToastService,
    private alertController: AlertController,
    private route: ActivatedRoute,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnDestroy(): void {
    this.dm11Sub?.unsubscribe();
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (tabParam === 'fichas' || tabParam === 'garantias' || tabParam === 'afiliados' || tabParam === 'dm11') {
      this.tabActiva = tabParam;
    }

    const u = this.authService.obtenerUsuarioActual();
    if (u) {
      this.dm11Form.medicoSolicitante = `${u.srs_nombre || ''} ${u.srs_apellido || ''}`.trim();
    }

    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.cargandoEspecialidades = false;
      const mg = this.especialidadesSelector.find(e => e.spc_codigo === 'MG' || e.spc_nombre.toLowerCase().includes('medicina general'));
      if (mg && !this.especialidadDirectaId) {
        this.especialidadDirectaId = mg.spc_id;
      }
      if (mg && !this.dm11Form.especialidadOrigenId) {
        this.dm11Form.especialidadOrigenId = mg.spc_id;
      }
      this.reconstruirDoctoresSolicitantes();
    });
    this.medicoService.listarMedicos().pipe(catchError(() => of([] as Medico[]))).subscribe(lista => {
      this.medicosInternos = lista;
      this.reconstruirDoctoresSolicitantes();
    });
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });
    this.consultaExternaSrv.listarConsultoresExternos().pipe(catchError(() => of([] as ConsultorExterno[]))).subscribe(lista => {
      this.consultoresExternos = lista;
    });

    if (this.tabActiva === 'garantias') {
      this.cargarCarpetasGarantia();
    } else if (this.tabActiva === 'fichas') {
      this.cargarFichasHoy();
    } else if (this.tabActiva === 'afiliados') {
      this.cargarAfiliados();
    } else if (this.tabActiva === 'dm11') {
      this.cargarTabDm11();
    }
  }

  ionViewWillEnter(): void {
    if (this.tabActiva === 'garantias' && !this.carpetaParaDevolucion) {
      this.cargarCarpetasGarantia();
    } else if (this.tabActiva === 'fichas') {
      this.cargarFichasHoy();
    } else if (this.tabActiva === 'dm11' && !this.mostrandoFormularioDm11) {
      this.cargarTabDm11();
    }
  }

  onCambiarTab(tab: 'afiliados' | 'fichas' | 'garantias' | 'dm11'): void {
    this.tabActiva = tab;
    if (tab === 'garantias') {
      this.carpetaParaDevolucion = null;
      this.cargarCarpetasGarantia();
    } else if (tab === 'fichas') {
      this.cargarFichasHoy();
    } else if (tab === 'afiliados' && this.resultadosAfiliados.length === 0 && !this.afiliadoSeleccionado) {
      this.cargarAfiliados();
    } else if (tab === 'dm11') {
      this.mostrandoFormularioDm11 = false;
      this.cargarTabDm11();
    }
  }

  cargarTabDm11(): void {
    this.cargarDerivacionesDm11();
  }

  private cargarDerivacionesDm11(): void {
    this.dm11Sub?.unsubscribe();
    this.cargandoDerivacionesDm11 = true;
    this.dm11Sub = this.interconsultaService.recargarInterconsultas().pipe(
      catchError(() => of([] as Interconsulta[]))
    ).subscribe(lista => {
      this.derivacionesExternasDm11 = lista
        .filter(ic => ic.itc_tipo_derivacion === 'EXTERNA' || ic.itc_tipo_derivacion === 'TRANSFERENCIA' || Boolean(ic.itc_numero_dm11))
        .sort((a, b) => b.itc_id - a.itc_id);
      this.cargandoDerivacionesDm11 = false;
    });
  }

  get derivacionesExternasDm11EnCursoCount(): number {
    return this.derivacionesExternasDm11.filter(ic => ic.itc_estado !== 'resuelta' && ic.itc_estado !== 'rechazada').length;
  }

  get derivacionesExternasDm11AtendidosCount(): number {
    return this.derivacionesExternasDm11.filter(ic => ic.itc_estado === 'resuelta' || ic.itc_estado === 'rechazada').length;
  }

  get derivacionesExternasDm11Filtradas(): Interconsulta[] {
    const base = this.derivacionesExternasDm11.filter(ic =>
      this.subTabDm11 === 'atendidos'
        ? (ic.itc_estado === 'resuelta' || ic.itc_estado === 'rechazada')
        : (ic.itc_estado !== 'resuelta' && ic.itc_estado !== 'rechazada')
    );
    const q = this.filtroDm11Texto.trim().toLowerCase();
    if (!q) return base;
    return base.filter(ic => {
      const texto = [
        ic.itc_numero_dm11,
        ic.itc_codigo_derivacion,
        ic.itc_paciente_nombre,
        ic.itc_consultor_externo?.cst_nombre_completo,
        ic.itc_destino_transferencia,
        ic.itc_medico_solicitante,
        ic.itc_especialidad_nombre,
        ic.itc_respuesta,
        this.nombreEspecialidad(ic.itc_especialidad_id),
      ].filter(Boolean).join(' ').toLowerCase();
      return texto.includes(q);
    });
  }

  abrirNuevoDm11(): void {
    this.mostrandoFormularioDm11 = true;
    this.ultimoDm11Emitido = null;
    if (this.filtroRolAfiliado === 'DESAFILIADOS') {
      this.filtroRolAfiliado = 'BENEFICIARIO';
      this.resultadosAfiliados = [];
    }
    if (!this.afiliadoSeleccionado && this.contexto.pacienteActual?.id) {
      this.padron.obtenerPaciente(this.contexto.pacienteActual.id).pipe(
        catchError(() => of(null))
      ).subscribe(p => {
        if (p && !this.afiliadoSeleccionado) {
          this.seleccionarAfiliado(p);
          this.dm11Form.numeroDocumentoCarnet = this.numeroCarnetGarantia || p.numeroDocumento || p.matricula || '';
          this.dm11Form.carnetRetenido = true;
        }
      });
    } else if (!this.afiliadoSeleccionado && this.resultadosAfiliados.length === 0) {
      this.cargarAfiliados();
    }
  }

  volverAListaDm11(): void {
    this.mostrandoFormularioDm11 = false;
    this.cargarDerivacionesDm11();
  }

  irAEmitirDm11(modo: 'EXTERNA' | 'TRANSFERENCIA' = 'EXTERNA'): void {
    if (this.afiliadoSeleccionado) {
      this.dm11Form.numeroDocumentoCarnet = this.numeroCarnetGarantia || this.afiliadoSeleccionado.numeroDocumento || this.afiliadoSeleccionado.matricula || '';
      this.dm11Form.carnetRetenido = true;
    }
    this.dm11Form.tipoDerivacion = modo;
    if (modo === 'TRANSFERENCIA') {
      this.dm11Form.tipoAtencionDm11 = 'TRANSFERENCIA';
      this.dm11Form.documentosAdjuntos = 'Hoja de Transferencia Médica + Historia Base + Estudios/Placas';
    } else if (this.dm11Form.tipoAtencionDm11 === 'TRANSFERENCIA') {
      this.dm11Form.tipoAtencionDm11 = 'VALORACION';
      this.dm11Form.documentosAdjuntos = 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas';
    }
    this.ultimoDm11Emitido = null;
    this.mostrandoFormularioDm11 = true;
    this.tabActiva = 'dm11';
    this.cargarTabDm11();
  }

  irADevolucionDesdeAfiliado(c: CarpetaGarantiaCarnet): void {
    this.tabActiva = 'garantias';
    this.iniciarDevolucionCarnet(c);
    this.cargarCarpetasGarantia();
  }

  descargarComprobanteCarnet(carpetaId: number): void {
    if (!carpetaId || this.descargandoComprobante) return;
    this.descargandoComprobante = true;
    this.consultaExternaSrv.descargarComprobanteGarantiaPdf(carpetaId).subscribe({
      next: resp => {
        this.descargandoComprobante = false;
        const blob = resp.body;
        if (!blob) return;
        this.mostrarVisorPdf(blob, 'Comprobante de Garantía de Carnet (File)', `Comprobante_Carnet_${carpetaId}.pdf`);
      },
      error: () => {
        this.descargandoComprobante = false;
        this.toastService.error('No se pudo generar el Comprobante de Garantía de Carnet PDF.');
      }
    });
  }

  mostrarVisorPdf(blob: Blob, titulo: string, nombreArchivo: string): void {
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = crearVisorPdf(this.sanitizer, blob, titulo, nombreArchivo);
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

  get consultorDm11Seleccionado(): ConsultorExterno | null {
    return this.consultoresExternos.find(c => c.cst_id === this.dm11Form.consultorExternoId) ?? null;
  }

  private buscarEspecialidadPorCodigoONombre(codigo: string, textoNombre: string): Especialidad | undefined {
    const cUp = codigo.toUpperCase();
    return this.especialidadesSelector.find(e => (e.spc_codigo || '').toUpperCase() === cUp)
      ?? this.especialidadesSelector.find(e => e.spc_nombre.toLowerCase().includes(textoNombre.toLowerCase()));
  }

  private reconstruirDoctoresSolicitantes(): void {
    const opciones: DoctorSolicitanteOpcion[] = [];
    const vistos = new Set<string>();

    for (const m of this.medicosInternos) {
      const nombre = [m.mdc_nombre, m.mdc_apellido_paterno, m.mdc_apellido_materno].filter(Boolean).join(' ').trim();
      const espNombre = this.nombreEspecialidad(m.mdc_especialidad_id) || 'Especialidad Médica';
      const key = nombre.toLowerCase();
      if (nombre && !vistos.has(key)) {
        vistos.add(key);
        opciones.push({
          clave: `MED:${m.mdc_id}`,
          nombre,
          especialidadId: m.mdc_especialidad_id,
          especialidadNombre: espNombre,
        });
      }
    }

    const referentesDm11: Array<{ nombre: string; codigo: string; texto: string }> = [
      { nombre: 'Juan Luna Aguilar', codigo: 'MG', texto: 'medicina general' },
      { nombre: 'Sol Mamani', codigo: 'GIN', texto: 'ginecolog' },
      { nombre: 'Evelyn Valda', codigo: 'PED', texto: 'pediatr' },
      { nombre: 'Benjamín Castelo', codigo: 'MI', texto: 'medicina interna' },
    ];
    for (const r of referentesDm11) {
      if (vistos.has(r.nombre.toLowerCase())) continue;
      const esp = this.buscarEspecialidadPorCodigoONombre(r.codigo, r.texto);
      vistos.add(r.nombre.toLowerCase());
      opciones.push({
        clave: `REF:${r.codigo}:${r.nombre}`,
        nombre: r.nombre,
        especialidadId: esp?.spc_id ?? null,
        especialidadNombre: esp?.spc_nombre ?? 'Consulta Externa',
      });
    }

    this.doctoresSolicitantes = opciones;

    if (!this.dm11DoctorSeleccionadoClave && opciones.length > 0) {
      const u = this.authService.obtenerUsuarioActual();
      const medUsuario = u ? this.medicosInternos.find(m => m.mdc_usuario_id === u.srs_id) : null;
      if (medUsuario) {
        this.alCambiarDoctorSolicitante(`MED:${medUsuario.mdc_id}`);
      } else {
        const mgDef = opciones.find(o => o.especialidadNombre.toLowerCase().includes('medicina general')) ?? opciones[0];
        this.alCambiarDoctorSolicitante(mgDef.clave);
      }
    }
  }

  alCambiarDoctorSolicitante(clave: string): void {
    this.dm11DoctorSeleccionadoClave = clave;
    if (clave === '__OTRO__') {
      if (this.doctoresSolicitantes.some(d => d.nombre === this.dm11Form.medicoSolicitante)) {
        this.dm11Form.medicoSolicitante = '';
      }
      return;
    }
    const sel = this.doctoresSolicitantes.find(d => d.clave === clave);
    if (!sel) return;
    this.dm11Form.medicoSolicitante = sel.nombre;
    if (sel.especialidadId) {
      this.dm11Form.especialidadOrigenId = sel.especialidadId;
    }
  }

  alCambiarModoDerivacionDm11(modo: 'EXTERNA' | 'TRANSFERENCIA'): void {
    this.dm11Form.tipoDerivacion = modo;
    if (modo === 'TRANSFERENCIA') {
      this.dm11Form.tipoAtencionDm11 = 'TRANSFERENCIA';
      this.dm11Form.documentosAdjuntos = 'Hoja de Transferencia Médica + Historia Base + Estudios/Placas';
      if (!this.dm11Form.motivo.trim()) {
        this.dm11Form.motivo = 'TRANSFERENCIA MÉDICA EXTERNA PARA ATENCIÓN ESPECIALIZADA / RESOLUCIÓN';
      }
    } else {
      if (this.dm11Form.tipoAtencionDm11 === 'TRANSFERENCIA') {
        this.dm11Form.tipoAtencionDm11 = 'VALORACION';
      }
      this.dm11Form.documentosAdjuntos = 'Form. DM-11 + Carnet de Asegurado + Estudios/Placas';
      this.alCambiarConsultorOTipoDm11();
    }
  }

  alCambiarConsultorOTipoDm11(): void {
    if (this.dm11Form.tipoDerivacion === 'TRANSFERENCIA') return;
    const c = this.consultorDm11Seleccionado;
    if (!c) return;
    if (this.dm11Form.tipoAtencionDm11 === 'CONTROL') {
      this.dm11Form.motivo = `CONTROL POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    } else if (this.dm11Form.tipoAtencionDm11 === 'VALORACION') {
      this.dm11Form.motivo = `VALORACIÓN POR ESPECIALIDAD - ${c.cst_especialidad_nombre.toUpperCase()}`;
    } else if (!this.dm11Form.motivo.trim()) {
      this.dm11Form.motivo = `ESTUDIO / PROCEDIMIENTO - ${c.cst_especialidad_nombre.toUpperCase()}`;
    }
  }

  emitirFormDm11(): void {
    const p = this.afiliadoSeleccionado;
    if (!p || !p.derechos?.vigente || this.emitiendoDm11) return;
    const esTransferencia = this.dm11Form.tipoDerivacion === 'TRANSFERENCIA';
    if (!esTransferencia && !this.dm11Form.consultorExternoId) {
      this.toastService.advertencia('Seleccione el Consultor Externo Asociado.');
      return;
    }
    if (esTransferencia && !this.dm11Form.destinoTransferencia.trim() && !this.dm11Form.consultorExternoId) {
      this.toastService.advertencia('Indique el Hospital / Centro Externo de destino para la Transferencia Médica.');
      return;
    }
    const yaRetenido = Boolean(this.estadoAfiliado?.carpetaActiva?.cgc_carnet_retenido);
    const numCarnet = (this.dm11Form.numeroDocumentoCarnet || p.numeroDocumento || p.matricula || '').trim();
    if (!yaRetenido && (!this.dm11Form.carnetRetenido || !numCarnet)) {
      this.toastService.error('Para derivar al asegurado con su File debe dejar retenido el Carnet en garantía.');
      return;
    }

    this.emitiendoDm11 = true;
    this.consultaExternaSrv.emitirSolicitudDm11({
      personaId: p.id,
      tipoDerivacion: this.dm11Form.tipoDerivacion,
      consultorExternoId: this.dm11Form.consultorExternoId,
      destinoTransferencia: esTransferencia ? (this.dm11Form.destinoTransferencia.trim() || undefined) : undefined,
      especialidadOrigenId: this.dm11Form.especialidadOrigenId,
      medicoSolicitante: this.dm11Form.medicoSolicitante.trim() || 'Médico Tratante CSCyRA',
      tipoAtencionDm11: esTransferencia ? 'TRANSFERENCIA' : this.dm11Form.tipoAtencionDm11,
      motivo: this.dm11Form.motivo.trim() || undefined,
      lugarFunciones: this.dm11Form.lugarFunciones.trim() || 'LA PAZ',
      documentosAdjuntos: this.dm11Form.documentosAdjuntos.trim() || undefined,
      fileEntregadoDetalle: this.dm11Form.fileEntregadoDetalle.trim() || undefined,
      carnetRetenido: yaRetenido || this.dm11Form.carnetRetenido,
      numeroDocumentoCarnet: numCarnet,
      urgente: this.dm11Form.urgente,
    }).subscribe({
      next: res => {
        this.emitiendoDm11 = false;
        const numero = res.interconsulta.itc_numero_dm11 || res.interconsulta.itc_codigo_derivacion || `DM11-${res.interconsulta.itc_id}`;
        const consultorNombre = esTransferencia
          ? (res.interconsulta.itc_destino_transferencia || res.interconsulta.itc_consultor_externo?.cst_nombre_completo || 'Centro Externo')
          : (res.interconsulta.itc_consultor_externo?.cst_nombre_completo || 'Consultor Externo');
        this.ultimoDm11Emitido = {
          id: res.interconsulta.itc_id,
          numero,
          consultorNombre,
          tipoDerivacion: this.dm11Form.tipoDerivacion,
        };
        this.toastService.exito(`${esTransferencia ? 'Hoja de Transferencia' : 'Form. DM-11'} ${numero} emitido (plazo retorno 15 días).`);
        if (res.interconsulta?.itc_id) {
          this.derivacionesExternasDm11 = [
            res.interconsulta,
            ...this.derivacionesExternasDm11.filter(d => d.itc_id !== res.interconsulta.itc_id),
          ];
        }
        this.seleccionarAfiliado(p);
        this.abrirPdfDm11(res.interconsulta.itc_id, numero);
      },
      error: err => {
        this.emitiendoDm11 = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo emitir el documento de derivación externa.');
      }
    });
  }

  abrirPdfDm11(interconsultaId: number, codigo?: string, tipoDerivacion?: Interconsulta['itc_tipo_derivacion']): void {
    this.interconsultaService.descargarHojaDerivacionPdf(interconsultaId).subscribe({
      next: resp => {
        const blob = resp.body;
        if (!blob) return;
        const etiqueta = codigo || this.ultimoDm11Emitido?.numero || `Derivacion_${interconsultaId}`;
        const esTransferencia = tipoDerivacion ? tipoDerivacion === 'TRANSFERENCIA' : this.dm11Form.tipoDerivacion === 'TRANSFERENCIA';
        const titulo = esTransferencia
          ? `Hoja de Transferencia Médica (${etiqueta})`
          : `Form. DM-11 — Solicitud de Atención Externa (${etiqueta})`;
        this.mostrarVisorPdf(blob, titulo, `${etiqueta}.pdf`);
      },
      error: () => this.toastService.error('No se pudo abrir el PDF del Form. DM-11.')
    });
  }

  alCambiarFiltroRol(rol: 'BENEFICIARIO' | 'TODOS' | 'TITULAR' | 'DESAFILIADOS'): void {
    this.filtroRolAfiliado = rol;
    this.afiliadoSeleccionado = null;
    this.estadoAfiliado = null;
    this.cargarAfiliados();
  }

  cargarAfiliados(): void {
    const q = this.terminoAfiliado.trim();
    this.buscandoAfiliados = true;
    this.afiliadoSeleccionado = null;
    this.estadoAfiliado = null;

    if (this.filtroRolAfiliado === 'DESAFILIADOS') {
      this.resultadosAfiliados = [];
      forkJoin({
        bajas: this.padron.listarBajas(q.length >= 2 ? { q } : {}).pipe(catchError(() => of([] as Baja[]))),
        sinCoberturaAtendidos: this.padron.buscarPacientes({
          ...(q.length >= 2 ? { q } : {}),
          derechosVigentes: false,
          conAtencionConsulta: true,
          limit: 50,
        }).pipe(catchError(() => of({ total: 0, page: 1, limit: 50, items: [] as Paciente[] }))),
      }).subscribe({
        next: ({ bajas, sinCoberturaAtendidos }) => {
          const mapa = new Map<number, DesafiliadoHistorialItem>();
          for (const p of sinCoberturaAtendidos.items) {
            const c = p.atencionesConsultaCount;
            const partesAtencion = c ? [
              c.citasAtendidas > 0 ? `${c.citasAtendidas} cita(s) atendida(s)` : '',
              c.notas > 0 ? `${c.notas} nota(s) clínica(s)` : '',
              c.carpetas > 0 ? `${c.carpetas} carpeta(s)` : '',
              c.derivaciones > 0 ? `${c.derivaciones} derivación(es)` : '',
            ].filter(Boolean) : [];
            mapa.set(p.id, {
              personaId: p.id,
              nombreCompleto: p.nombreCompleto,
              ci: `${p.numeroDocumento || 'S/D'}${p.complemento ? '-' + p.complemento : ''}`,
              matricula: p.matricula ?? null,
              tipo: p.rol === 'BENEFICIARIO' ? 'BENEFICIARIO' : 'TITULAR',
              empresaNombre: p.empleador?.razonSocial ?? null,
              causal: p.derechos?.motivo || 'Sin cobertura activa',
              atencionesResumen: partesAtencion.join(' · ') || 'Atendido en Consulta Externa',
              fechaBaja: null,
              estadoEtiqueta: 'Sin Cobertura / Desafiliado',
              enCesantia: false,
              paciente: p,
            });
          }
          // Solo enriquece con datos de Baja formal a quienes sí tuvieron atención en Consulta Externa.
          for (const b of bajas) {
            const previo = mapa.get(b.baj_persona_id);
            if (!previo) continue;
            mapa.set(b.baj_persona_id, {
              ...previo,
              tipo: b.baj_tipo || previo.tipo,
              empresaNombre: b.empresa?.razonSocial || previo.empresaNombre,
              causal: b.causalEtiqueta || b.baj_causal || previo.causal,
              fechaBaja: b.baj_fecha_hecho_generador || b.baj_fecha_presentacion || previo.fechaBaja,
              estadoEtiqueta: b.enCesantia ? 'Baja en Cesantía' : (b.baj_estado === 'ANULADA' ? 'Baja Anulada' : 'Baja Registrada'),
              enCesantia: Boolean(b.enCesantia),
            });
          }
          this.resultadosDesafiliados = Array.from(mapa.values()).sort((a, b) => {
            if (a.fechaBaja && !b.fechaBaja) return -1;
            if (!a.fechaBaja && b.fechaBaja) return 1;
            if (a.fechaBaja && b.fechaBaja) return b.fechaBaja.localeCompare(a.fechaBaja);
            return a.nombreCompleto.localeCompare(b.nombreCompleto);
          });
          this.buscandoAfiliados = false;
        },
        error: () => {
          this.resultadosDesafiliados = [];
          this.buscandoAfiliados = false;
          this.toastService.error('No se pudo consultar el historial de desafiliados atendidos.');
        },
      });
      return;
    }

    this.resultadosDesafiliados = [];
    this.padron.buscarPacientes({
      ...(q.length >= 2 ? { q } : {}),
      ...(this.filtroRolAfiliado !== 'TODOS' ? { rol: this.filtroRolAfiliado } : {}),
      derechosVigentes: true,
      limit: 50,
    }).subscribe({
      next: res => {
        this.resultadosAfiliados = res.items;
        this.buscandoAfiliados = false;
      },
      error: () => {
        this.resultadosAfiliados = [];
        this.buscandoAfiliados = false;
        this.toastService.error('No se pudo consultar el padrón de Afiliaciones.');
      }
    });
  }

  seleccionarDesafiliado(item: DesafiliadoHistorialItem): void {
    if (item.paciente) {
      this.seleccionarAfiliado(item.paciente);
      return;
    }
    this.padron.obtenerPaciente(item.personaId).subscribe({
      next: p => this.seleccionarAfiliado(p),
      error: () => this.toastService.error('No se pudo cargar el detalle del asegurado desafiliado.'),
    });
  }

  buscarEnAfiliaciones(): void {
    const q = this.terminoAfiliado.trim();
    if (q.length === 1) {
      this.toastService.advertencia('Ingrese al menos 2 caracteres (o deje vacío para listar todos).');
      return;
    }
    this.cargarAfiliados();
  }

  seleccionarAfiliado(p: Paciente): void {
    this.afiliadoSeleccionado = p;
    this.estadoAfiliado = null;
    this.entregarFichaClinica = true;
    this.numeroCarnetGarantia = p.numeroDocumento || '';
    this.carnetRetenido = Boolean(p.derechos?.enCesantia) || this.entregarFichaClinica;
    this.observacionesCarpeta = '';

    if (!p.derechos?.vigente) {
      return;
    }
    this.cargandoEstadoAfiliado = true;
    this.consultaExternaSrv.obtenerEstadoAfiliado(p.id).subscribe({
      next: est => {
        this.estadoAfiliado = est;
        this.cargandoEstadoAfiliado = false;
        if (est.requiereCarnetGarantiaObligatorio || this.entregarFichaClinica) {
          this.carnetRetenido = true;
        }
      },
      error: () => {
        this.cargandoEstadoAfiliado = false;
      }
    });
  }

  alCambiarEntregaFicha(): void {
    if (this.afiliadoSeleccionado?.derechos?.enCesantia || this.entregarFichaClinica) {
      this.carnetRetenido = true;
    }
  }

  get requiereGarantiaCarnet(): boolean {
    return Boolean(this.afiliadoSeleccionado?.derechos?.enCesantia || this.entregarFichaClinica);
  }

  admitirDesdeAfiliaciones(): void {
    const p = this.afiliadoSeleccionado;
    if (!p || !p.derechos?.vigente || this.admitiendo) return;

    if (this.requiereGarantiaCarnet && (!this.carnetRetenido || !this.numeroCarnetGarantia.trim())) {
      this.toastService.error('Debe registrar el Carnet de Identidad dejado en garantía (obligatorio por entrega de ficha o cesantía).');
      return;
    }

    this.admitiendo = true;
    this.consultaExternaSrv.admisionDirectaAfiliado({
      personaId: p.id,
      especialidadId: this.especialidadDirectaId,
      entregarFichaClinica: this.entregarFichaClinica,
      carnetRetenido: this.carnetRetenido,
      numeroDocumentoCarnet: this.numeroCarnetGarantia.trim(),
      fileEntregadoDetalle: this.fileEntregadoDetalle.trim() || 'Historia Base / Ficha Clínica',
      observaciones: this.observacionesCarpeta.trim() || undefined,
    }).subscribe({
      next: res => {
        this.admitiendo = false;
        this.contexto.establecerDesdePaciente(res.paciente, res.reserva.rsr_id, res.especialidad.spc_id);
        this.toastService.exito(`Carpeta ${res.carpeta.cgc_numero_carpeta} registrada. Pase a atención.`);
        const esOdo = res.especialidad.spc_codigo === CODIGO_ESPECIALIDAD.ODONTOLOGIA;
        this.router.navigate([esOdo ? '/consulta-externa/consulta' : '/consulta-externa/signos-vitales']);
      },
      error: err => {
        this.admitiendo = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo completar la admisión desde Afiliaciones.');
      }
    });
  }

  soloRegistrarCarpetaYCarnet(): void {
    const p = this.afiliadoSeleccionado;
    if (!p || !p.derechos?.vigente || this.admitiendo) return;
    if (this.requiereGarantiaCarnet && (!this.carnetRetenido || !this.numeroCarnetGarantia.trim())) {
      this.toastService.error('Debe registrar el Carnet de Identidad en garantía.');
      return;
    }

    this.admitiendo = true;
    this.consultaExternaSrv.abrirCarpetaGarantia({
      personaId: p.id,
      entregarFichaClinica: this.entregarFichaClinica,
      carnetRetenido: this.carnetRetenido,
      numeroDocumentoCarnet: this.numeroCarnetGarantia.trim(),
      fileEntregadoDetalle: this.fileEntregadoDetalle.trim() || 'Historia Base / Ficha Clínica',
      observaciones: this.observacionesCarpeta.trim() || 'Entrega de Historia Base / Ficha Clínica en Ventanilla',
    }).subscribe({
      next: cap => {
        this.admitiendo = false;
        this.toastService.exito(`Carpeta ${cap.cgc_numero_carpeta} y garantía de carnet registradas (plazo 15 días).`);
        this.seleccionarAfiliado(p);
      },
      error: err => {
        this.admitiendo = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la carpeta/garantía.');
      }
    });
  }

  alCambiarSubTabGarantias(tab: 'pendientes' | 'atendidos'): void {
    this.subTabGarantias = tab;
    this.soloCarnetsRetenidos = tab === 'pendientes';
    this.carpetaParaDevolucion = null;
    this.cargarCarpetasGarantia();
  }

  get carpetasGarantiaVisibles(): CarpetaGarantiaCarnet[] {
    const porEstado = this.carpetasGarantia.filter(c =>
      this.subTabGarantias === 'pendientes'
        ? c.cgc_carnet_retenido
        : (!c.cgc_carnet_retenido || c.cgc_estado_carpeta === 'DEVUELTA')
    );
    const q = this.filtroGarantiaTexto.trim().toLowerCase();
    if (!q) return porEstado;
    return porEstado.filter(c => {
      const derivTexto = (c.derivacionesVinculadas || [])
        .map(d => `${d.itc_codigo} ${d.itc_destino} ${d.itc_medico_solicitante || ''}`)
        .join(' ');
      const texto = [
        c.cgc_numero_carpeta,
        c.pacienteNombre,
        c.pacienteCi,
        c.cgc_numero_documento_carnet,
        c.cgc_informe_recibido,
        c.cgc_observaciones,
        derivTexto,
      ].filter(Boolean).join(' ').toLowerCase();
      return texto.includes(q);
    });
  }

  cargarCarpetasGarantia(): void {
    this.soloCarnetsRetenidos = this.subTabGarantias === 'pendientes';
    this.cargandoGarantias = true;
    this.consultaExternaSrv.listarCarpetasGarantia(this.soloCarnetsRetenidos).subscribe({
      next: lista => {
        this.carpetasGarantia = lista;
        this.cargandoGarantias = false;
      },
      error: () => {
        this.carpetasGarantia = [];
        this.cargandoGarantias = false;
      }
    });
  }

  iniciarDevolucionCarnet(c: CarpetaGarantiaCarnet): void {
    this.carpetaParaDevolucion = c;
    this.retornoFileDevuelto = true;
    this.retornoInformeRecibido = '';
    this.retornoObservaciones = '';
  }

  cancelarDevolucionCarnet(): void {
    this.carpetaParaDevolucion = null;
    this.retornoInformeRecibido = '';
    this.retornoObservaciones = '';
  }

  confirmarDevolucionCarnet(): void {
    const c = this.carpetaParaDevolucion;
    if (!c || this.confirmandoDevolucion) return;
    if (!this.retornoFileDevuelto) {
      this.toastService.error('El asegurado debe entregar su File / Historia Base completa antes de recuperar su Carnet.');
      return;
    }

    this.confirmandoDevolucion = true;
    this.consultaExternaSrv.devolverCarnetGarantia(c.cgc_id, {
      fileDevuelto: this.retornoFileDevuelto,
      informeRecibido: this.retornoInformeRecibido.trim() || 'Informe de atención externa y contrareferencia devueltos en archivo',
      observaciones: this.retornoObservaciones.trim() || undefined,
    }).subscribe({
      next: () => {
        this.confirmandoDevolucion = false;
        this.toastService.exito('File recibido, contrareferencia registrada y Carnet devuelto al asegurado.');
        this.carpetaParaDevolucion = null;
        this.cargarCarpetasGarantia();
        this.cargarDerivacionesDm11();
        if (this.afiliadoSeleccionado?.id === c.cgc_persona_id) {
          this.seleccionarAfiliado(this.afiliadoSeleccionado);
        }
      },
      error: err => {
        this.confirmandoDevolucion = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el retorno del File y devolución del Carnet.');
      }
    });
  }

  devolverCarnet(c: CarpetaGarantiaCarnet): void {
    this.iniciarDevolucionCarnet(c);
  }

  onEspecialidadChange(): void {
    this.nuevaBusqueda();
    this.cargarFichasHoy();
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  private requiereSignosVitales(): boolean {
    const espId = this.reservaHoy?.rsr_especialidad_id ?? this.especialidadId;
    return codigoEspecialidad(this.especialidades, espId) !== CODIGO_ESPECIALIDAD.ODONTOLOGIA;
  }

  cargarFichasHoy(): void {
    this.cargandoFichas = true;
    this.reservaService.reservasEnRango(this.fechaValidacion, this.fechaValidacion).pipe(
      map(reservas => reservas
        .filter(r =>
          (!this.especialidadId || mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId)) &&
          (r.rsr_estado === 'confirmada' || r.rsr_estado === 'pendiente' || r.rsr_estado === 'atendida')
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (FichaHoy | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearFicha(r, p)),
            catchError(() => of(null))
          )))
      )
    ).subscribe({
      next: filas => {
        this.fichasHoy = filas.filter((f): f is FichaHoy => !!f);
        this.cargandoFichas = false;
      },
      error: () => {
        this.fichasHoy = [];
        this.cargandoFichas = false;
      }
    });
  }

  private mapearFicha(r: Reserva, p: Paciente): FichaHoy {
    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      habilitada: r.rsr_estado === 'confirmada' || r.rsr_estado === 'pendiente'
    };
  }

  seleccionarFicha(item: FichaHoy): void {
    if (!item.habilitada) return;
    this.persona = item.paciente;
    this.reservaHoy = item.reserva;
    this.entregarFichaClinica = true;
    this.numeroCarnetGarantia = item.paciente.numeroDocumento || '';
    this.carnetRetenido = Boolean(item.paciente.derechos?.enCesantia) || this.entregarFichaClinica;
  }

  async admitir(): Promise<void> {
    if (!this.reservaHoy || !this.persona) return;
    if ((this.persona.derechos?.enCesantia || this.entregarFichaClinica) && (!this.carnetRetenido || !this.numeroCarnetGarantia.trim())) {
      this.toastService.error('Registre el Carnet de Identidad en garantía antes de admitir.');
      return;
    }

    const espNombre = this.nombreEspecialidad(this.reservaHoy.rsr_especialidad_id) || this.nombreEspecialidad(this.especialidadId);
    const alert = await this.alertController.create({
      header: 'Confirmar admisión',
      message: `¿Confirma que desea admitir a ${this.persona.nombreCompleto} a consulta de ${espNombre} (${this.reservaHoy.rsr_hora})?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Admitir', role: 'confirm' }
      ]
    });
    await alert.present();

    const { role } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    this.ejecutarAdmision();
  }

  private ejecutarAdmision(): void {
    if (!this.reservaHoy || !this.persona) return;
    this.admitiendo = true;
    const espNombre = this.nombreEspecialidad(this.reservaHoy.rsr_especialidad_id) || this.nombreEspecialidad(this.especialidadId);

    this.consultaExternaSrv.abrirCarpetaGarantia({
      personaId: this.persona.id,
      reservaId: this.reservaHoy.rsr_id,
      entregarFichaClinica: this.entregarFichaClinica,
      carnetRetenido: this.carnetRetenido,
      numeroDocumentoCarnet: this.numeroCarnetGarantia.trim(),
      fileEntregadoDetalle: this.entregarFichaClinica ? (this.fileEntregadoDetalle.trim() || 'Historia Base / Ficha Clínica') : undefined,
      observaciones: `Admisión de ficha ${this.reservaHoy.rsr_hora} (${espNombre})`,
    }).pipe(
      switchMap(() => this.reservaService.actualizarEstado(this.reservaHoy!.rsr_id, 'atendida'))
    ).subscribe({
      next: () => {
        this.contexto.establecerDesdePaciente(this.persona!, this.reservaHoy!.rsr_id, this.reservaHoy!.rsr_especialidad_id);
        this.admitiendo = false;
        this.admitido = true;
        this.router.navigate([this.requiereSignosVitales()
          ? '/consulta-externa/signos-vitales'
          : '/consulta-externa/consulta']);
      },
      error: err => {
        this.admitiendo = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo completar la admisión.');
      }
    });
  }

  nuevaBusqueda(): void {
    this.persona = null;
    this.reservaHoy = null;
    this.admitido = false;
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
  }
}
