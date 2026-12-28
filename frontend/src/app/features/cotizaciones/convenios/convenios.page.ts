import { AuthService } from '../../../core/services/auth.service';
import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom, forkJoin } from 'rxjs';
import qrcode from 'qrcode-generator';
import { HttpErrorResponse } from '@angular/common/http';
import { DocumentosEmitidosService } from '../../../core/services/documentos-emitidos.service';
import { escaparDatosHtml, tablaAmortizacionHtml } from './convenios-plantillas';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import {
  ConvenioPago,
  CuotaConvenio,
  MetadataAmortizacionDs25714,
  NotaAvisoCoactiva,
  NotaCargoCoactiva,
  InformeProcesoCoactivo,
  PlanillaSalarios
} from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';
import { GestionPlanillasService } from '../planillas/gestion-planillas.service';
import {
  DatosDocumentosPortalPdf,
  PortalDocumentosPdfService,
  TrabajadorPdfItem
} from '../portal-empleador/services/portal-documentos-pdf.service';
import { numeroALetras } from '../../../core/utils/numero-a-letras.util';

export interface CuotaSimulada {
  numero: number;
  fechaPago: string;
  diaSemanaTexto?: string;
  ajustadaPorHabil?: boolean;
  motivoAjusteHabil?: string;
  saldoInicial: number;
  capital: number;
  interes: number;
  totalCuota: number;
  totalCuotaExacta: number;
  cuotaUfv: number;
  saldoFinal: number;
}

@Component({
  standalone: false,
  selector: 'app-convenios',
  templateUrl: './convenios.page.html',
  styleUrls: ['./convenios.page.scss']
})
export class ConveniosPage implements OnInit, OnDestroy {
  private syncPlanillasTimer?: ReturnType<typeof setInterval>;
  private sincronizandoSilencioso = false;
  private readonly alVolverFocoVentana = () => this.sincronizarPlanillasSilencioso();
  empresas: Empresa[] = [];
  empresaSeleccionada: Empresa | null = null;
  cargandoEmpresas = false;

  vista: 'listado' | 'nuevo-convenio' | 'habilitar-planillas' | 'pasados-coactivo' | 'coactiva' = 'habilitar-planillas';

  // Filtros del listado
  filtroEmpresaId: number | 'todas' = 'todas';
  filtroEstado: string = 'todos';
  cargandoConvenios = false;
  errorConvenios = '';
  private consultaConveniosSeq = 0;

  // Datos de cabecera TABLA DE AMORTIZACIONES (D.S. 25714) cargados desde BD
  numeroPatronal = '';
  fechaReporte = new Date().toISOString().slice(0, 10);
  fechaAnteriorReporte = '';
  ufvReporte = 0;
  tasaInteresAnual = 9.99; // Tasa BCB referencial en cabecera
  tasaInteresMensual = 1.0; // 0.01 (1% mensual sobre capital inicial)
  numeroCuotas = 0; // Mínimo 0, Máximo 60
  consultandoUfv = false;

  // Desglose de Deuda Liquidada desde Base de Datos
  aportesDevengados = 0;
  actualizaciones = 0;
  intereses = 0;
  multas = 0;
  gastosJudiciales = 0;
  aplicarGastosJudiciales3Pct = false;
  origenDesgloseActual = 'Cargando desde Base de Datos...';
  periodosEnMoraLista: string[] = [];
  sectorEmpresaActual = '';
  plazoDiasSectorActual = 30;
  detallePeriodosDeuda: Array<{
    periodo: string;
    periodoGestion?: number;
    periodoMes?: number;
    fechaVencimiento: string;
    diasMora: number;
    aporteDevengado: number;
    actualizacionUfv: number;
    interes: number;
    multa: number;
    multaNoPresentacion1Pct?: number;
    subtotal: number;
    planillaPresentada?: boolean;
    planillaId?: number | null;
    codigoTramite?: string;
    numeroEmpleados?: number;
    estadoPlanilla?: string;
    fechaPresentacion?: string | null;
    enInformeCoactivo?: boolean;
    informeCoactivoNumero?: string | null;
    tipoCalculo?: 'PLANILLA_DECLARADA' | 'TASACION';
    calculadoPorTasacion?: boolean;
    habilitadoRegularizacion?: boolean;
    estadoRegularizacion?: 'TASACION_COACTIVO' | 'PLANILLA_REGULARIZADA' | 'PENDIENTE_REGULARIZAR';
    planillaReferenciaTasacion?: {
      id: number;
      periodoTexto: string;
      periodoGestion: number;
      periodoMes: number;
      totalGanado: number;
      totalAporte: number;
      numeroEmpleados: number;
    } | null;
  }> = [];
  mostrarDetallePeriodos = false;

  // Depósito Inicial (30% exacto + Formulario de Pago / Boleta Bancaria)
  porcentajeInicial = 30;
  fechaDepositoInicial = new Date().toISOString().slice(0, 10);
  fechaLimiteQr = new Date().toISOString().slice(0, 10);
  ufvDiaDeposito30 = 0;
  cuotaInicial = 0;
  montoTotal = 0;
  bancoDepositoInicial = 'Banco Unión S.A.';
  numeroCuentaFiscalPrueba = '1-0000004928124';
  nroComprobanteInicial = '';
  errorComprobanteInicial = '';
  private checkCompInicialTimer?: ReturnType<typeof setTimeout>;
  private checkCompInicialSeq = 0;
  montoDepositadoInicial: number | null = null;
  cuentaDepositoInicial = '1-0000004928124 (Banco Unión S.A.)';
  empleadorACargo = '';
  qrPago30DataUrl = '';
  ordenPago30Generada = false;
  qrVencido = false;
  fechaVencimientoQr = '';
  pago30ConfirmadoBanco = false;
  cuentaBancariaCscra = 'Banco Unión S.A. · Cta. Fiscal Recaudadora N° 1-0000004928124 (CSCyRA)';
  private retomarDirectoAlCargar = false;
  private irARegistroDepositoAlCargar = false;

  get deposito30Registrado(): boolean {
    return Boolean(
      this.ordenPago30Generada &&
      !this.qrVencido &&
      this.nroComprobanteInicial.trim().length > 0 &&
      !this.errorComprobanteInicial &&
      this.cuentaDepositoInicial.trim().length > 0 &&
      this.cuotaInicial > 0
    );
  }
  ultimaPlanillaPresentada: {
    id: number;
    periodoGestion: number;
    periodoMes: number;
    periodoTexto: string;
    fechaPresentacion?: string;
    estado: string;
    totalAporte: number;
  } | null = null;
  verificandoJudicial = false;
  estadoJudicialConfirmado: 'pendiente' | 'libre' | 'judicial' = 'libre';
  enProcesoJudicial = false;
  informeJudicialActivoNumero = '';
  convenioVigenteActivo: {
    id: number;
    numeroConvenio: string;
    fechaSuscripcion: string;
    saldoInsoluto: number;
  } | null = null;

  // Verificación por el funcionario de las planillas subidas por el empleador + cotejo con físico
  planillasFisicasVerificadas: Record<string, boolean> = {};
  periodoPlanillaExpandido: string | null = null;

  // Habilitación de subida de planillas para el empleador (pestaña al lado de Recepción de Pagos)
  habilitacionEmpresaActual: {
    empresaId: number;
    habilitado: boolean;
    avisoAfiliacionesConfirmado: boolean;
    mesesHabilitados: string[];
    habilitadoEn?: string | null;
    expiraEn?: string | null;
    plazoVencido?: boolean;
    fechaHabilitacion: string | null;
    habilitadoPor: string;
    observaciones: string;
    cotBloqueado: boolean;
    todasCuotasPagadas: boolean;
  } | null = null;

  get fechaVencimientoHabilitacionTexto(): string {
    const expira = this.habilitacionEmpresaActual?.expiraEn;
    if (!expira) return '';
    const d = new Date(expira);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  get tiempoRestanteHabilitacion(): string {
    const expira = this.habilitacionEmpresaActual?.expiraEn;
    if (!expira) return '';
    const diffMs = new Date(expira).getTime() - Date.now();
    if (diffMs <= 0) return 'Vencido';
    const totalMin = Math.floor(diffMs / 60000);
    const horas = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    return `${horas}h ${mins}m restantes`;
  }
  avisoAfiliacionesCheck = false;
  observacionesHabilitacion = '';
  guardandoHabilitacion = false;
  modalHabilitarEmpleadorAbierto = false;
  mostrarIndicacionesEmpleador = false;
  planillaEnVistaPrevia: {
    periodo: string;
    fechaVencimiento: string;
    diasMora: number;
    aporteDevengado: number;
    actualizacionUfv: number;
    interes: number;
    multa: number;
    subtotal: number;
    planillaPresentada?: boolean;
    planillaId?: number | null;
    codigoTramite?: string;
    numeroEmpleados?: number;
    estadoPlanilla?: string;
    fechaPresentacion?: string | null;
  } | null = null;
  cargandoVisorPlanilla = false;
  errorVisorPlanilla = '';
  visorPlanillaPdfUrl: SafeResourceUrl | null = null;
  private visorPlanillaBlobUrl: string | null = null;
  visorPlanillaNombreArchivo = '';

  get periodosEnMoraTexto(): string {
    return this.periodosEnMoraLista.join(', ');
  }

  get todasPlanillasSubidasPorEmpleador(): boolean {
    return (
      this.detallePeriodosDeuda.length > 0 &&
      this.detallePeriodosDeuda.every(d => Boolean(d.planillaPresentada))
    );
  }

  get periodosPendientesSubidaTexto(): string {
    return this.detallePeriodosDeuda
      .filter(d => !d.planillaPresentada)
      .map(d => d.periodo)
      .join(', ');
  }

  get tienePeriodosEnTasacionCoactivo(): boolean {
    return this.detallePeriodosDeuda.some(d => Boolean(d.calculadoPorTasacion));
  }

  get tienePeriodosHabilitadosRegularizar(): boolean {
    return this.detallePeriodosDeuda.some(d => !d.planillaPresentada);
  }

  // Sub-pestaña en Recepción de Pagos (cuotas vs extensión máx 10 días)
  vistaDetalleConvenio: 'cuotas' | 'extension' | 'kardex-cobro' | 'kardex-pagados' = 'cuotas';
  kardexMotivoSeleccionado: {
    titulo: string;
    subtitulo: string;
    normaLegal: string;
    montoBs: number;
    formula: string;
    explicacion: string;
    periodos: string;
    respaldoCoactivo: string;
    fechaCorte: string;
    ufvCorte: number;
  } | null = null;
  cuotaParaAmpliar: CuotaConvenio | null = null;
  diasAmpliacion = 5;
  motivoAmpliacion = '';
  ampliandoCuota = false;

  // Notas legales automáticas generadas desde los períodos reales de la empresa en BD
  notaPeriodoDeuda = '';
  notaCargoNumero = '';
  citeInformeTecnico = '';
  hojaRuta = '';
  fechaHojaRuta = new Date().toISOString().slice(0, 10);
  numeroReciboOficial = '';
  fechaReciboOficial = new Date().toISOString().slice(0, 10);
  matriculaSeprec = '';
  testimonioPoder = '';
  testimonioConstitucion = '';
  mostrarRequisitosInforme = true;
  requisitosInformeChecklist = [
    { id: 'recibo30', label: 'Recibo Oficial de Caja original del 30% de la deuda', checked: false },
    { id: 'nit', label: 'Fotocopia del NIT', checked: false },
    { id: 'seprec', label: 'Certificado de Actualización de Matrícula de Comercio (SEPREC)', checked: false },
    { id: 'ci_rep', label: 'Fotocopia de Cédula de Identidad del Representante Legal', checked: false },
    { id: 'poder', label: 'Fotocopia de Poder a favor del Representante Legal (Testimonio)', checked: false },
    { id: 'constitucion', label: 'Fotocopia de Escritura Pública de Constitución (Testimonio)', checked: false },
    { id: 'croquis_dom', label: 'Fotocopia croquis Domicilio Fiscal', checked: false },
    { id: 'croquis_rep', label: 'Fotocopia croquis Representante Legal', checked: false },
  ];

  get cantidadCamposRespaldoFaltantes(): number {
    const obligatorios = [
      this.numeroReciboOficial,
      this.fechaReciboOficial,
      this.hojaRuta,
      this.fechaHojaRuta,
      this.citeInformeTecnico,
      this.matriculaSeprec,
      this.testimonioPoder,
      this.testimonioConstitucion,
    ];
    return obligatorios.filter(v => String(v || '').trim().length === 0).length;
  }

  get cantidadRequisitosDocumentalesFaltantes(): number {
    return this.requisitosInformeChecklist.filter(r => !r.checked).length;
  }

  get requisitosInformeCompletos(): boolean {
    return this.cantidadCamposRespaldoFaltantes === 0 && this.cantidadRequisitosDocumentalesFaltantes === 0;
  }
  lugarFechaPie = '';
  observaciones = '';

  guardando = false;
  exportandoExcel = false;
  calculandoDeudaMora = false;
  periodosEnMoraDetectados = 0;

  cuotasSimuladas: CuotaSimulada[] = [];
  fechasPagoPersonalizadas: string[] = [];
  readonly diasPagoPermitidos: number[] = Array.from({ length: 25 }, (_, idx) => idx + 1);
  diaBasePagoMensual = 15;
  mesInicioCuotas = '';
  fechaPrimeraCuotaElegida = '';
  errorFechaCuotaRango = '';

  // Convenios registrados en base de datos
  conveniosRegistrados: ConvenioPago[] = [];

  // Títulos Coactivos (Notas de Aviso, Notas de Cargo 3%, Informes Coactivos)
  notasAviso: NotaAvisoCoactiva[] = [];
  notasCargo: NotaCargoCoactiva[] = [];
  informesCoactivos: InformeProcesoCoactivo[] = [];
  cargandoCoactiva = false;

  // Formulario de emisión de título coactivo basado en deuda real de BD
  coactivaEmpresa: Empresa | null = null;
  coactivaTipoTitulo: 'NOTA_AVISO' | 'NOTA_CARGO' | 'INFORME_COACTIVO' = 'NOTA_AVISO';
  coactivaNumeroTitulo = '';
  coactivaMontoBase = 0;
  coactivaAportesDevengados = 0;
  coactivaRecargosMora = 0;
  coactivaPeriodosCount = 0;
  coactivaPeriodos = '';
  coactivaObservaciones = 'Liquidación practicada conforme a D.S. 25714 y Ley 2434.';
  guardandoCoactiva = false;
  subiendoPdfId: number | null = null;
  mostrarNormativa = false;

  // Buscador y resumen de mora por empresa
  resumenMoraPorEmpresa: Record<
    number,
    { periodosEnMora: number; montoReferencial: number; tieneMora: boolean; numeroPatronal: string }
  > = {};
  cargandoResumen = false;
  errorEmpresas = '';
  errorResumen = '';
  errorTitulos = '';
  cargandoBase = false;
  private consultaDeuda = 0;
  readonly puedeCobrar = ['admin', 'cotizaciones', 'juridica'].includes(inject(AuthService).obtenerRolActual()?.rls_codigo || '');
  fuenteUfvActual = '';
  sincronizandoUfvBcb = false;
  fechaMaximaUfvBcb = '';
  ufvDisponibleBcb = true;
  errorUfvBcb = '';
  private consultaUfvSeq = 0;


  // Modal de detalle de cuotas y pago
  convenioSeleccionado: ConvenioPago | null = null;
  cargandoDetalleConvenio = false;
  cuotaEnPago: CuotaConvenio | null = null;
  pagoBanco = 'Banco Unión S.A. · Cta. Fiscal N° 1-0000004928124';
  pagoNroComprobante = '';
  errorComprobanteCuota = '';
  private checkCompCuotaTimer?: ReturnType<typeof setTimeout>;
  private checkCompCuotaSeq = 0;
  pagoFecha = new Date().toISOString().slice(0, 10);
  pagoUfvDiaDeposito = 0;
  pagoUfvDisponible = true;
  errorPagoUfv = '';
  pagoCuotaActualizadaBs = 0;
  pagoDiferenciaUfvBs = 0;
  pagoMonto = 0;
  pagoObservaciones = '';
  procesandoPagoCuota = false;

  private readonly emisionDocumental = inject(DocumentosEmitidosService);
  emitiendoDocumento = false;

  visorDocConvenio: {
    titulo: string;
    subtitulo: string;
    url: SafeResourceUrl;
    rawUrl: string;
    blob?: Blob;
    nombreArchivo: string;
    esPdf: boolean;
  } | null = null;
  readonly bancosDisponibles = ['Banco Unión S.A.'];

  constructor(
    private cotizacionesService: CotizacionesService,
    private padronService: PadronService,
    private toast: ToastService,
    private sanitizer: DomSanitizer,
    private gestionPlanillasService: GestionPlanillasService,
    private portalPdfService: PortalDocumentosPdfService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.actualizarLugarFechaAutomatico();
    this.alCambiarFechaReporte();
    this.cargarEmpresas();
    this.cargarResumenMoraEmpresas();
    this.cargarConvenios();
    this.iniciarSincronizacionSilenciosaPlanillas();
  }

  ngOnDestroy(): void {
    if (this.syncPlanillasTimer) {
      clearInterval(this.syncPlanillasTimer);
      this.syncPlanillasTimer = undefined;
    }
    window.removeEventListener('focus', this.alVolverFocoVentana);
    document.removeEventListener('visibilitychange', this.alVolverFocoVentana);
  }

  private iniciarSincronizacionSilenciosaPlanillas(): void {
    window.addEventListener('focus', this.alVolverFocoVentana);
    document.addEventListener('visibilitychange', this.alVolverFocoVentana);
    this.syncPlanillasTimer = setInterval(() => {
      if (document.hidden) return;
      this.sincronizarPlanillasSilencioso();
    }, 3500);
  }

  private sincronizarPlanillasSilencioso(): void {
    if (this.sincronizandoSilencioso || this.calculandoDeudaMora) return;
    if (!this.empresaSeleccionada) return;
    if (this.vista !== 'habilitar-planillas' && this.vista !== 'nuevo-convenio') return;
    if (this.vista === 'nuevo-convenio' && this.ordenPago30Generada && !this.qrVencido) return;

    const empId = this.empresaSeleccionada.mpr_id;
    const fechaConsulta = this.fechaReporte || new Date().toISOString().slice(0, 10);
    this.sincronizandoSilencioso = true;

    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(empId, fechaConsulta).subscribe({
      next: desglose => {
        this.sincronizandoSilencioso = false;
        if (!this.empresaSeleccionada || this.empresaSeleccionada.mpr_id !== empId) return;

        const firmaAnterior = JSON.stringify(
          (this.detallePeriodosDeuda || []).map(d => `${d.periodo}:${d.planillaPresentada}:${d.planillaId}:${d.subtotal}`)
        );
        const nuevosPeriodos = desglose.detallePeriodos || [];
        const firmaNueva = JSON.stringify(
          nuevosPeriodos.map((d: { periodo: string; planillaPresentada?: boolean; planillaId?: number | null; subtotal: number }) => `${d.periodo}:${d.planillaPresentada}:${d.planillaId}:${d.subtotal}`)
        );
        if (firmaAnterior === firmaNueva) return;

        this.detallePeriodosDeuda = nuevosPeriodos;
        this.periodosEnMoraDetectados = desglose.periodosEnMoraCount || 0;
        this.periodosEnMoraLista = desglose.periodosEnMoraLista || [];
        this.ultimaPlanillaPresentada = desglose.ultimaPlanillaPresentada || null;

        if (desglose.tieneDeudaEnBd && desglose.subtotalDeuda > 0) {
          this.aportesDevengados = desglose.aportesDevengados;
          this.actualizaciones = desglose.actualizaciones;
          this.intereses = desglose.intereses;
          this.multas = desglose.multas;
          const tieneNotaCargoOCoactivo =
            Boolean(desglose.notaCargoNumero) ||
            Boolean(desglose.informeCoactivoActivo) ||
            Boolean(desglose.enProcesoJudicial);
          this.aplicarGastosJudiciales3Pct = tieneNotaCargoOCoactivo;
          this.gastosJudiciales = tieneNotaCargoOCoactivo
            ? (Number(desglose.gastosJudiciales) > 0
                ? Number(desglose.gastosJudiciales)
                : Number(((this.aportesDevengados + this.actualizaciones) * 0.03).toFixed(2)))
            : 0;
          this.sincronizarMontoTotalDesdeDesglose(true);
        }
      },
      error: () => {
        this.sincronizandoSilencioso = false;
      }
    });
  }

  cargarResumenMoraEmpresas(): void {
    this.cargandoResumen = true;
    this.errorResumen = '';
    this.cotizacionesService.listarResumenMoraEmpresas().subscribe({
      next: lista => {
        const mapa: Record<
          number,
          { periodosEnMora: number; montoReferencial: number; tieneMora: boolean; numeroPatronal: string }
        > = {};
        for (const item of lista) {
          mapa[item.empresaId] = {
            periodosEnMora: item.periodosEnMora,
            montoReferencial: item.montoReferencial,
            tieneMora: item.tieneMora,
            numeroPatronal: item.numeroPatronal || ''
          };
        }
        this.resumenMoraPorEmpresa = mapa;
        this.cargandoResumen = false;
      },
      error: () => { this.cargandoResumen = false; this.errorResumen = 'No se pudo consultar la mora de las empresas.'; }
    });
  }

  seleccionarFiltroEmpresaListado(empresaId: number | 'todas'): void {
    this.filtroEmpresaId = empresaId;
    this.alCambiarFiltroConvenios();
  }

  seleccionarEmpresaCoactiva(emp: Empresa): void {
    this.coactivaEmpresa = emp;
    this.coactivaNumeroTitulo = '';
    this.coactivaObservaciones = '';
    this.precargarMontoCoactivaEmpresa();
  }

  seleccionarEmpresaConvenio(emp: Empresa): void {
    this.empresaSeleccionada = emp;
    this.habilitacionEmpresaActual = null;
    this.montoTotal = 0;
    this.cuotasSimuladas = [];
    this.notaCargoNumero = '';
    this.ordenPago30Generada = false;
    this.qrVencido = false;
    this.fechaVencimientoQr = '';
    this.pago30ConfirmadoBanco = false;
    this.nroComprobanteInicial = '';
    this.planillasFisicasVerificadas = {};
    this.periodoPlanillaExpandido = null;
    this.empleadorACargo = emp.mpr_representante_legal || emp.mpr_razon_social || '';
    this.alCambiarEmpresaFormulario();
  }

  etiquetaEmpresaConMora(emp: Empresa): string {
    const info = this.resumenMoraPorEmpresa[emp.mpr_id];
    const base = `${emp.mpr_razon_social} (NIT: ${emp.mpr_nit})`;
    if (!info) return base;
    if (info.tieneMora) {
      return `${base} — EN MORA (${info.periodosEnMora} per.)`;
    }
    return `${base} — Sin deudas / Al día`;
  }

  empresaTieneMora(emp: Empresa | null): boolean {
    if (!emp) return false;
    return Boolean(this.resumenMoraPorEmpresa[emp.mpr_id]?.tieneMora);
  }

  private actualizarLugarFechaAutomatico(): void {
    const f = this.fechaReporte || new Date().toISOString().slice(0, 10);
    const partes = f.split('-');
    const fechaFormateada = partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : f;
    this.lugarFechaPie = `La Paz, ${fechaFormateada}`;
  }

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.padronService.listarEmpresas().subscribe({
      next: emps => {
        this.empresas = emps || [];
        this.cargandoEmpresas = false;
        this.errorEmpresas = '';
      },
      error: () => { this.cargandoEmpresas = false; this.errorEmpresas = 'No se pudo cargar el padrón de empresas.'; }
    });
  }

  irAListadoConvenios(): void {
    this.vista = 'listado';
    this.convenioSeleccionado = null;
    this.cuotaEnPago = null;
    this.cargarConvenios();
  }

  alCambiarFiltroConvenios(): void {
    this.convenioSeleccionado = null;
    this.cuotaEnPago = null;
    this.cargarConvenios();
  }

  cargarConvenios(): void {
    const seq = ++this.consultaConveniosSeq;
    this.cargandoConvenios = true;
    this.errorConvenios = '';
    const filtros: { empresaId?: number; estado?: string } = {};
    if (this.filtroEmpresaId !== 'todas') {
      filtros.empresaId = Number(this.filtroEmpresaId);
    }
    if (this.filtroEstado !== 'todos') {
      filtros.estado = this.filtroEstado;
    }

    this.cotizacionesService.listarConvenios(filtros).subscribe({
      next: lista => {
        if (seq !== this.consultaConveniosSeq) return;
        this.conveniosRegistrados = lista || [];
        this.cargandoConvenios = false;
      },
      error: () => {
        if (seq !== this.consultaConveniosSeq) return;
        this.conveniosRegistrados = [];
        this.cargandoConvenios = false;
        this.errorConvenios = 'No se pudieron cargar los convenios de pago.';
        if (this.vista !== 'listado') this.toast.error(this.errorConvenios);
      }
    });
  }

  cargarTitulosCoactivos(): void {
    if (!this.puedeCobrar) return;
    this.cargandoCoactiva = true;
    this.errorTitulos = '';
    forkJoin([this.cotizacionesService.listarNotasAviso(), this.cotizacionesService.listarNotasCargo(), this.cotizacionesService.listarInformesCoactivos()]).subscribe({
      next: ([avisos, cargos, informes]) => {
        this.notasAviso = avisos;
        this.notasCargo = cargos;
        this.informesCoactivos = informes;
        this.cargandoCoactiva = false;
      },
      error: () => { this.cargandoCoactiva = false; this.errorTitulos = 'No se pudieron consultar los títulos de cobranza.'; }
    });
  }

  obtenerNombreEmpresa(empresaId: number): string {
    const emp = this.empresas.find(e => e.mpr_id === empresaId);
    return emp ? `${emp.mpr_razon_social} (NIT: ${emp.mpr_nit})` : `Empresa #${empresaId}`;
  }

  alCambiarFechaReporte(): void {
    if (!this.fechaReporte || !/^\d{4}-\d{2}-\d{2}$/.test(this.fechaReporte)) return;
    const anio = Number(this.fechaReporte.slice(0, 4));
    if (anio < 2000 || anio > 2100) return;

    // El depósito del 30% y el QR son válidos únicamente para la fecha exacta liquidada (por variación diaria de UFV)
    this.fechaDepositoInicial = this.fechaReporte;
    this.fechaLimiteQr = this.fechaReporte;
    if (this.ordenPago30Generada && this.fechaVencimientoQr && this.fechaVencimientoQr !== this.fechaReporte) {
      this.ordenPago30Generada = false;
      this.qrPago30DataUrl = '';
      this.nroComprobanteInicial = '';
    }

    const seq = ++this.consultaUfvSeq;
    const fechaConsultada = this.fechaReporte;
    this.actualizarLugarFechaAutomatico();
    this.consultandoUfv = true;

    if (this.empresaSeleccionada) {
      this.calcularDeudaEmpresaSeleccionada(false);
    }

    this.cotizacionesService.consultarUfvTablaAmortizacion(fechaConsultada).subscribe({
      next: info => {
        if (seq !== this.consultaUfvSeq) return;
        this.consultandoUfv = false;
        this.fechaAnteriorReporte = info.fechaAnterior;
        this.tasaInteresAnual = info.tasaInteresAnual;
        if (info.ultimaFechaBcb) {
          this.fechaMaximaUfvBcb = info.ultimaFechaBcb;
        }
        if (info.ufvDisponible === false || !info.ufvReporte || info.ufvReporte <= 0) {
          this.ufvDisponibleBcb = false;
          this.ufvReporte = 0;
          this.fuenteUfvActual = '';
          this.errorUfvBcb =
            info.mensajeError ||
            `No existe UFV oficial publicada por el BCB para el ${fechaConsultada}. Última fecha disponible: ${this.fechaMaximaUfvBcb || 'sin registros'}.`;
          this.cuotasSimuladas = [];
          this.toast.advertencia(this.errorUfvBcb);
          return;
        }
        this.ufvDisponibleBcb = true;
        this.errorUfvBcb = '';
        this.ufvReporte = info.ufvReporte;
        this.ufvDiaDeposito30 = info.ufvReporte;
        this.fuenteUfvActual = info.fuenteUfv || 'Banco Central de Bolivia (API oficial)';
        this.fechasPagoPersonalizadas = [];
        this.recalcularCuotas();
      },
      error: () => {
        if (seq !== this.consultaUfvSeq) return;
        this.consultandoUfv = false;
        this.ufvDisponibleBcb = false;
        this.ufvReporte = 0;
        this.errorUfvBcb = 'No se pudo consultar la UFV oficial del BCB para esta fecha.';
        this.cuotasSimuladas = [];
      }
    });
  }

  alCambiarFechaDepositoInicial(): void {
    if (!this.fechaDepositoInicial || !/^\d{4}-\d{2}-\d{2}$/.test(this.fechaDepositoInicial)) return;
    const anio = Number(this.fechaDepositoInicial.slice(0, 4));
    if (anio < 2000 || anio > 2100) return;

    // Como la UFV varía cada día, la fecha de depósito del 30%, la fecha de reporte y la vigencia del QR deben ser el mismo día
    this.fechaReporte = this.fechaDepositoInicial;
    this.fechaLimiteQr = this.fechaDepositoInicial;
    this.alCambiarFechaReporte();
  }

  sincronizarUfvDesdeBcb(): void {
    this.sincronizandoUfvBcb = true;
    this.cotizacionesService.sincronizarUfvBcb().subscribe({
      next: res => {
        this.sincronizandoUfvBcb = false;
        this.toast.exito(res?.mensaje || 'UFVs actualizadas desde la API oficial del BCB');
        this.alCambiarFechaReporte();
      },
      error: err => {
        this.sincronizandoUfvBcb = false;
        this.toast.advertencia(
          err?.error?.error?.message || 'No se pudo conectar con el BCB en este momento; se usa el último registro verificado'
        );
      }
    });
  }

  alCambiarEmpresaFormulario(): void {
    if (!this.empresaSeleccionada) return;
    this.calcularDeudaEmpresaSeleccionada(true, true);
  }

  /**
   * Consulta en PostgreSQL el desglose real de deuda de la empresa seleccionada:
   * Aportes Devengados, Actualizaciones UFV, Intereses BCB, Multas y 3% Gastos Judiciales (Nota de Cargo).
   * Si la empresa no tiene deuda en mora en BD, deja todos los montos en 0.00.
   */
  calcularDeudaEmpresaSeleccionada(mostrarNotificacion = false, usarFechaDeBd = false): void {
    if (!this.empresaSeleccionada) return;
    const empId = this.empresaSeleccionada.mpr_id;
    const seq = ++this.consultaDeuda;
    this.calculandoDeudaMora = true;
    this.periodosEnMoraDetectados = 0;
    this.periodosEnMoraLista = [];

    const fechaConsulta = this.fechaReporte || new Date().toISOString().slice(0, 10);
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(empId, fechaConsulta).subscribe({
      next: desglose => {
        if (seq !== this.consultaDeuda || this.empresaSeleccionada?.mpr_id !== empId) return;
        this.calculandoDeudaMora = false;
        this.numeroPatronal = desglose.numeroPatronal || '';
        this.fechaAnteriorReporte = desglose.fechaAnteriorReporte || this.fechaAnteriorReporte;
        this.ufvReporte = desglose.ufvReporte || this.ufvReporte;
        this.tasaInteresAnual = desglose.tasaInteresAnual || this.tasaInteresAnual;
        this.periodosEnMoraDetectados = desglose.periodosEnMoraCount || 0;
        this.periodosEnMoraLista = desglose.periodosEnMoraLista || [];
        this.sectorEmpresaActual = desglose.sectorEmpresa || '';
        this.plazoDiasSectorActual = desglose.plazoDiasSector || 30;
        this.detallePeriodosDeuda = desglose.detallePeriodos || [];
        if (this.retomarDirectoAlCargar && !desglose.convenioVigenteActivo) {
          this.estadoJudicialConfirmado = 'libre';
          this.retomarDirectoAlCargar = false;
          this.enProcesoJudicial = false;
        } else if (usarFechaDeBd) {
          this.estadoJudicialConfirmado = 'libre';
          this.enProcesoJudicial = false;
          this.planillasFisicasVerificadas = {};
        }
        this.informeJudicialActivoNumero = desglose.informeCoactivoActivo?.numeroInforme || '';
        this.convenioVigenteActivo = desglose.convenioVigenteActivo || null;
        this.empleadorACargo =
          desglose.representanteLegal ||
          this.empresaSeleccionada?.mpr_representante_legal ||
          this.empresaSeleccionada?.mpr_razon_social ||
          '';
        this.ultimaPlanillaPresentada = desglose.ultimaPlanillaPresentada || null;
        this.cargarHabilitacionEmpresaActual();
        this.actualizarLugarFechaAutomatico();

        if (desglose.tieneDeudaEnBd && desglose.subtotalDeuda > 0) {
          this.aportesDevengados = desglose.aportesDevengados;
          this.actualizaciones = desglose.actualizaciones;
          this.intereses = desglose.intereses;
          this.multas = desglose.multas;
          this.notaPeriodoDeuda = desglose.notaPeriodoDeuda || '';
          this.notaCargoNumero = desglose.notaCargoNumero || '';
          const tieneNotaCargoOCoactivo =
            Boolean(desglose.notaCargoNumero) ||
            Boolean(desglose.informeCoactivoActivo) ||
            Boolean(desglose.enProcesoJudicial);
          this.aplicarGastosJudiciales3Pct = tieneNotaCargoOCoactivo;
          this.gastosJudiciales = tieneNotaCargoOCoactivo
            ? (Number(desglose.gastosJudiciales) > 0
                ? Number(desglose.gastosJudiciales)
                : Number(((this.aportesDevengados + this.actualizaciones) * 0.03).toFixed(2)))
            : 0;
          if (!this.ordenPago30Generada || this.qrVencido) {
            this.fechaDepositoInicial = this.fechaReporte;
            this.fechaLimiteQr = this.fechaReporte;
          }
          this.ufvDiaDeposito30 = this.ufvReporte;
          this.fechasPagoPersonalizadas = [];
          this.origenDesgloseActual = `${desglose.periodosEnMoraCount} período(s) liquidado(s) desde Base de Datos (${desglose.empresaNombre})`;
          this.sincronizarMontoTotalDesdeDesglose(true);
          if (usarFechaDeBd) {
            this.restaurarEstadoQrEmpresa(desglose.empresaId);
          }
          if (this.irARegistroDepositoAlCargar) {
            this.irARegistroDepositoAlCargar = false;
            this.desplazarARegistroDeposito();
          }

          if (mostrarNotificacion) {
            this.toast.exito(
              `Datos cargados de ${desglose.empresaNombre}: ${desglose.periodosEnMoraCount} período(s) en mora · Total Bs ${desglose.subtotalDeuda.toLocaleString('es-BO')}`
            );
          }
        } else {
          // Si la empresa no tiene deuda en BD, poner todo en 0
          this.aportesDevengados = 0;
          this.actualizaciones = 0;
          this.intereses = 0;
          this.multas = 0;
          this.gastosJudiciales = 0;
          this.cuotaInicial = 0;
          this.montoTotal = 0;
          this.qrPago30DataUrl = '';
          this.notaCargoNumero = '';
          this.notaPeriodoDeuda = `La empresa ${desglose.empresaNombre} no registra períodos en mora pendientes de pago.`;
          this.origenDesgloseActual = `Sin períodos en mora en Base de Datos (${desglose.empresaNombre})`;
          this.fechasPagoPersonalizadas = [];
          this.recalcularCuotas(false);

          if (mostrarNotificacion) {
            this.toast.advertencia(`${desglose.empresaNombre} se encuentra al día y no registra deuda en mora en BD.`);
          }
        }
      },
      error: () => {
        if (seq !== this.consultaDeuda || this.empresaSeleccionada?.mpr_id !== empId) return;
        this.calculandoDeudaMora = false;
      }
    });
  }

  abrirNuevoConvenio(): void {
    this.vista = 'nuevo-convenio';
    if (this.empresaSeleccionada) {
      this.calcularDeudaEmpresaSeleccionada(false, true);
    }
  }

  identificarGrupo(_: number, grupo: { titulo: string }): string { return grupo.titulo; }
  identificarDocumento(_: number, fila: { empresaId: number; numero: string }): string { return fila.empresaId + ':' + fila.numero; }

  get titulosVisibles(): {titulo: string; filas: {empresaId: number; numero: string; fecha: string; monto: number; estado: string; aviso: NotaAvisoCoactiva | null; cargo: NotaCargoCoactiva | null}[]}[] {
    const id = this.coactivaEmpresa?.mpr_id;
    const incluir = (d: {empresaId: number}) => !id || d.empresaId === id;
    return [
      { titulo: 'Notas de aviso', filas: this.notasAviso.filter(incluir).map(aviso => ({
        empresaId: aviso.empresaId, numero: aviso.numeroNota, fecha: aviso.fechaEmision, monto: aviso.montoNotificado, estado: aviso.estado, aviso, cargo: null })) },
      { titulo: 'Notas de cargo', filas: this.notasCargo.filter(incluir).map(cargo => ({
        empresaId: cargo.empresaId, numero: cargo.numeroNota, fecha: cargo.fechaEmision, monto: cargo.totalConRecargo, estado: cargo.estado, aviso: null, cargo })) },
      { titulo: 'Informes coactivos', filas: this.informesCoactivos.filter(incluir).map(informe => ({
        empresaId: informe.empresaId, numero: informe.numeroInforme, fecha: informe.fechaEmision, monto: informe.montoCoactivo, estado: informe.estadoProceso, aviso: null, cargo: null })) }
    ];
  }

  abrirVistaCoactiva(): void {
    this.vista = 'coactiva';
    this.cargarTitulosCoactivos();

  }

  abrirPasadosCoactivo(): void {
    this.vista = 'pasados-coactivo';
    this.convenioSeleccionado = null;
    this.cargarConvenios();
    this.cargarTitulosCoactivos();
  }

  get conveniosPasadosACoactivo(): Array<{
    convenio: ConvenioPago;
    empresaNombre: string;
    numeroPatronal: string;
    numeroConvenio: string;
    motivo: string;
    fechaPase: string | Date | null;
    saldoAdeudado: number;
    informe: InformeProcesoCoactivo | null;
  }> {
    const estadosIncumplidos = new Set(['RESUELTO', 'INCUMPLIDO', 'RESCINDIDO', 'EN_COACTIVO', 'COACTIVO']);
    return this.conveniosRegistrados
      .filter(c => estadosIncumplidos.has(String(c.cvp_estado || '').toUpperCase()))
      .map(c => {
        const empresaId = Number(c.cvp_empresa_id);
        const emp = this.empresas.find(e => Number(e.mpr_id) === empresaId);
        const informe = this.informesCoactivos.find(inf => Number(inf.empresaId) === empresaId) || null;
        const meta = c.metadataAmortizacion;
        const motivoRaw = String(informe?.observaciones || c.observaciones || '').trim();
        const motivo = motivoRaw && !motivoRaw.startsWith('{')
          ? motivoRaw
          : 'Incumplimiento de cuota vencida sin extensión o mes regular posterior en mora';
        return {
          convenio: c,
          empresaNombre: emp?.mpr_razon_social || meta?.empresaNombre || this.obtenerNombreEmpresa(empresaId),
          numeroPatronal: meta?.numeroPatronal || emp?.mpr_numero_patronal || '—',
          numeroConvenio: c.cvp_numero_convenio,
          motivo,
          fechaPase: informe?.fechaEmision || c.cvp_fecha_suscripcion || null,
          saldoAdeudado: Number(informe?.montoCoactivo ?? c.cvp_saldo_insoluto ?? 0),
          informe,
        };
      });
  }

  verImprimirInformeLegal(fila: { convenio: ConvenioPago; informe: InformeProcesoCoactivo | null }): void {
    if (fila.informe) {
      this.imprimirInformeCoactivoPdf(fila.informe);
      return;
    }
    this.imprimirInformeTecnicoPdf(fila.convenio);
  }

  precargarMontoCoactivaEmpresa(): void {
    if (!this.coactivaEmpresa) return;
    const empresaId = this.coactivaEmpresa.mpr_id;
    this.coactivaMontoBase = 0;
    this.coactivaPeriodos = '';
    this.cargandoBase = true;
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(empresaId).subscribe({
      next: d => {
        if (empresaId !== this.coactivaEmpresa?.mpr_id) return;
        this.cargandoBase = false;
        if (d.tieneDeudaEnBd) {
          this.coactivaAportesDevengados = d.aportesDevengados;
          this.coactivaRecargosMora = Number(
            (d.actualizaciones + d.intereses + d.multas).toFixed(2)
          );
          this.coactivaPeriodosCount = d.periodosEnMoraCount || 0;
          const baseSin3Pct = Number(
            (d.aportesDevengados + d.actualizaciones + d.intereses + d.multas).toFixed(2)
          );
          this.coactivaMontoBase = baseSin3Pct > 0 ? baseSin3Pct : d.subtotalDeuda;
          this.coactivaPeriodos = d.periodosEnMoraLista?.length ? d.periodosEnMoraLista.join(', ') : '';
        } else {
          this.coactivaAportesDevengados = 0;
          this.coactivaRecargosMora = 0;
          this.coactivaPeriodosCount = 0;
          this.coactivaMontoBase = 0;
          this.coactivaPeriodos = 'Sin períodos en mora';
        }
      },
      error: () => { if (empresaId === this.coactivaEmpresa?.mpr_id) { this.cargandoBase = false; this.toast.error('No se pudo recuperar la deuda.'); } }
    });
  }

  alSeleccionarPdfNotaAviso(aviso: NotaAvisoCoactiva, event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;

    this.subiendoPdfId = aviso.id;
    this.cotizacionesService.subirPdfFirmadoNotaAviso(aviso.id, archivo).subscribe({
      next: actualizado => {
        this.subiendoPdfId = null;
        input.value = '';
        this.toast.exito(
          `Nota de Aviso ${actualizado.numeroNota} dada por AVISADA (PDF firmado validado · Estado: ${actualizado.estado})`
        );
        this.cargarTitulosCoactivos();
      },
      error: err => {
        this.subiendoPdfId = null;
        input.value = '';
        this.toast.error(err?.error?.error?.message || 'Error al subir el PDF firmado de la Nota de Aviso');
      }
    });
  }

  verPdfFirmadoNotaAviso(aviso: NotaAvisoCoactiva): void {
    this.cotizacionesService.descargarPdfFirmadoNotaAviso(aviso.id).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => {
        this.toast.advertencia('No se pudo abrir el PDF firmado de la Nota de Aviso');
      }
    });
  }

  alSeleccionarPdfNotaCargo(notaCargo: NotaCargoCoactiva, event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;

    this.subiendoPdfId = notaCargo.id;
    this.cotizacionesService.subirPdfFirmadoNotaCargo(notaCargo.id, archivo).subscribe({
      next: actualizada => {
        this.subiendoPdfId = null;
        input.value = '';
        this.toast.exito(
          `PDF firmado de Nota de Cargo ${actualizada.numeroNota} validado y registrado (Estado: ${actualizada.estado})`
        );
        this.cargarTitulosCoactivos();
      },
      error: err => {
        this.subiendoPdfId = null;
        input.value = '';
        this.toast.error(err?.error?.error?.message || 'Error al subir el PDF firmado');
      }
    });
  }

  verPdfFirmadoNotaCargo(notaCargo: NotaCargoCoactiva): void {
    this.cotizacionesService.descargarPdfFirmadoNotaCargo(notaCargo.id).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => {
        this.toast.advertencia('No se pudo abrir el PDF firmado de la Nota de Cargo');
      }
    });
  }

  alSeleccionarPdfConvenio(convenio: ConvenioPago, event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;

    this.subiendoPdfId = convenio.cvp_id;
    this.cotizacionesService.subirPdfFirmadoConvenio(convenio.cvp_id, archivo).subscribe({
      next: actualizado => {
        this.subiendoPdfId = null;
        input.value = '';
        if (this.convenioSeleccionado?.cvp_id === actualizado.cvp_id) {
          this.convenioSeleccionado = actualizado;
        }
        this.toast.exito(`PDF firmado del Convenio ${actualizado.cvp_numero_convenio} guardado en base de datos`);
        this.cargarConvenios();
      },
      error: err => {
        this.subiendoPdfId = null;
        input.value = '';
        this.toast.error(err?.error?.error?.message || 'Error al subir el PDF firmado del convenio');
      }
    });
  }

  verPdfFirmadoConvenio(convenio: ConvenioPago): void {
    this.cotizacionesService.descargarPdfFirmadoConvenio(convenio.cvp_id).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: () => {
        this.toast.advertencia('No se pudo abrir el PDF firmado del Convenio');
      }
    });
  }

  emitirTituloCoactivo(): void {
    if (!this.coactivaEmpresa) {
      this.toast.advertencia('Seleccione la empresa morosa');
      return;
    }
    if (!this.coactivaMontoBase || this.coactivaMontoBase <= 0) {
      this.toast.advertencia('El monto base debe ser mayor a cero');
      return;
    }

    if (this.guardandoCoactiva || this.cargandoBase || !this.puedeCobrar) return;
    if (!window.confirm('¿Emitir el documento de cobranza para ' + this.coactivaEmpresa.mpr_razon_social + ' por Bs ' + this.coactivaMontoBase.toFixed(2) + '?')) return;
    this.guardandoCoactiva = true;
    const empId = this.coactivaEmpresa.mpr_id;

    if (this.coactivaTipoTitulo === 'NOTA_AVISO') {
      this.cotizacionesService
        .crearNotaAviso({
          empresaId: empId,
          montoNotificado: Number(this.coactivaMontoBase),
          numeroNota: this.coactivaNumeroTitulo.trim() || undefined,
          periodosDeudores: this.coactivaPeriodos,
          observaciones: this.coactivaObservaciones
        })
        .subscribe({
          next: nav => {
            this.guardandoCoactiva = false;
            this.coactivaNumeroTitulo = '';
            this.toast.exito(`Nota de Aviso ${nav.numeroNota} emitida (plazo 10 días hábiles)`);
            this.cargarTitulosCoactivos();
          },
          error: () => {
            this.guardandoCoactiva = false;
            this.toast.error('No se pudo emitir la Nota de Aviso');
          }
        });
    } else if (this.coactivaTipoTitulo === 'NOTA_CARGO') {
      this.cotizacionesService
        .crearNotaCargo({
          empresaId: empId,
          montoBase: Number(this.coactivaMontoBase),
          numeroNota: this.coactivaNumeroTitulo.trim() || undefined,
          observaciones: `${this.coactivaPeriodos ? 'Períodos: ' + this.coactivaPeriodos + ' | ' : ''}${
            this.coactivaObservaciones
          }`
        })
        .subscribe({
          next: nca => {
            this.guardandoCoactiva = false;
            this.coactivaNumeroTitulo = '';
            this.toast.exito(
              `Nota de Cargo ${nca.numeroNota} emitida con Recargo Judicial 3% (+Bs ${nca.recargo3Pct})`
            );
            this.cargarTitulosCoactivos();
          },
          error: () => {
            this.guardandoCoactiva = false;
            this.toast.error('No se pudo emitir la Nota de Cargo');
          }
        });
    } else {
      this.cotizacionesService
        .crearInformeCoactivo({
          empresaId: empId,
          montoCoactivo: Number(this.coactivaMontoBase),
          numeroInforme: this.coactivaNumeroTitulo.trim() || undefined,
          detallePeriodos: this.coactivaPeriodos,
          observaciones: this.coactivaObservaciones
        })
        .subscribe({
          next: inf => {
            this.guardandoCoactiva = false;
            this.coactivaNumeroTitulo = '';
            this.toast.exito(`Informe de Proceso Coactivo ${inf.numeroInforme} emitido`);
            this.cargarTitulosCoactivos();
          },
          error: () => {
            this.guardandoCoactiva = false;
            this.toast.error('No se pudo emitir el Informe Coactivo');
          }
        });
    }
  }

  escalarAvisoANotaCargo(aviso: NotaAvisoCoactiva): void {
    if (!aviso.tieneArchivoFirmado && aviso.estado !== 'NOTIFICADA') {
      this.toast.advertencia(
        'Primero debe subir el PDF firmado de la Nota de Aviso para dar por avisado al empleador antes de escalar a Nota de Cargo (+3%).'
      );
      return;
    }
    this.cotizacionesService
      .crearNotaCargo({
        empresaId: aviso.empresaId,
        notaAvisoId: aviso.id,
        montoBase: Number(aviso.montoNotificado),
        observaciones: `Escalada desde Nota de Aviso ${aviso.numeroNota}. ${aviso.periodosDeudores || ''}`
      })
      .subscribe({
        next: nca => {
          this.toast.exito(
            `Nota de Cargo ${nca.numeroNota} generada con +3% Gastos Judiciales (Total: Bs ${nca.totalConRecargo})`
          );
          this.cargarTitulosCoactivos();
        },
        error: () => {
          this.toast.error('Esta Nota de Aviso ya fue escalada o ocurrió un error');
        }
      });
  }

  escalarCargoAInformeCoactivo(cargo: NotaCargoCoactiva): void {
    this.cotizacionesService
      .crearInformeCoactivo({
        empresaId: cargo.empresaId,
        notaCargoId: cargo.id,
        montoCoactivo: Number(cargo.totalConRecargo),
        detallePeriodos: cargo.observaciones || `Demanda coactiva por Nota de Cargo ${cargo.numeroNota}`,
        observaciones: `Proceso Coactivo iniciado por incumplimiento de Nota de Cargo ${cargo.numeroNota}`
      })
      .subscribe({
        next: inf => {
          this.toast.exito(`Informe Coactivo ${inf.numeroInforme} emitido por Bs ${inf.montoCoactivo}`);
          this.cargarTitulosCoactivos();
        },
        error: err => {
          this.toast.error(
            err?.error?.error?.message || 'No se pudo emitir el Informe Coactivo para esta Nota de Cargo'
          );
        }
      });
  }

  /**
   * Pasa una Nota de Cargo directamente a la Tabla de Amortizaciones (D.S. 25714),
   * precargando la empresa, el desglose de deuda en BD, el 3% de Gastos Judiciales y el N° de Nota de Cargo.
   */
  pasarNotaCargoAConvenio(cargo: NotaCargoCoactiva): void {
    const emp = this.empresas.find(e => e.mpr_id === cargo.empresaId) || null;
    if (emp) {
      this.empresaSeleccionada = emp;
    }
    this.vista = 'nuevo-convenio';
    this.notaCargoNumero = cargo.numeroNota;

    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(cargo.empresaId, this.fechaReporte).subscribe({
      next: d => {
        this.numeroPatronal = d.numeroPatronal || this.numeroPatronal;
        this.ufvReporte = d.ufvReporte || this.ufvReporte;
        this.fechaAnteriorReporte = d.fechaAnteriorReporte || this.fechaAnteriorReporte;
        this.periodosEnMoraDetectados = d.periodosEnMoraCount || 0;
        this.periodosEnMoraLista = d.periodosEnMoraLista || [];

        if (d.aportesDevengados > 0) {
          this.aportesDevengados = d.aportesDevengados;
          this.actualizaciones = d.actualizaciones;
          this.intereses = d.intereses;
          this.multas = d.multas;
        } else {
          const base = Number(cargo.montoBase) || 0;
          this.aportesDevengados = Number((base * 0.82).toFixed(2));
          this.actualizaciones = Number((base * 0.04).toFixed(2));
          this.intereses = Number((base * 0.11).toFixed(2));
          this.multas = Number((base - (this.aportesDevengados + this.actualizaciones + this.intereses)).toFixed(2));
        }

        this.gastosJudiciales = Number(cargo.recargo3Pct) || Number((Number(cargo.montoBase) * 0.03).toFixed(2));
        this.notaCargoNumero = cargo.numeroNota;
        this.notaPeriodoDeuda =
          d.notaPeriodoDeuda ||
          `La presente Tabla de Amortización corresponde a Aportes Devengados según Nota de Cargo Nº ${cargo.numeroNota}.`;
        this.origenDesgloseActual = `Nota de Cargo Nº ${cargo.numeroNota} (+3% Gastos Judiciales)`;
        this.fechasPagoPersonalizadas = [];
        this.sincronizarMontoTotalDesdeDesglose(true);
        this.toast.exito(`Nota de Cargo ${cargo.numeroNota} cargada en la Tabla de Amortizaciones D.S. 25714`);
      },
      error: () => {
        const base = Number(cargo.montoBase) || 0;
        this.aportesDevengados = Number((base * 0.82).toFixed(2));
        this.actualizaciones = Number((base * 0.04).toFixed(2));
        this.intereses = Number((base * 0.11).toFixed(2));
        this.multas = Number((base - (this.aportesDevengados + this.actualizaciones + this.intereses)).toFixed(2));
        this.gastosJudiciales = Number(cargo.recargo3Pct);
        this.sincronizarMontoTotalDesdeDesglose(true);
      }
    });
  }

  alCambiarNumeroCuotas(valor: unknown, inputEl?: HTMLInputElement): void {
    if (valor === '' || valor === null || valor === undefined) {
      this.numeroCuotas = 0;
      this.recalcularCuotas(false);
      return;
    }
    const num = Math.floor(Number(valor));
    if (!Number.isFinite(num) || num <= 0) {
      this.numeroCuotas = 0;
      if (inputEl) inputEl.value = '0';
      this.recalcularCuotas(false);
      return;
    }
    if (num > 60) {
      this.numeroCuotas = 60;
      if (inputEl) inputEl.value = '60';
      this.toast.advertencia('El máximo legal por D.S. 25714 es de 60 cuotas (5 años).');
      this.recalcularCuotas(false);
      return;
    }
    this.numeroCuotas = num;
    this.recalcularCuotas(false);
  }

  alToggleGastosJudiciales(): void {
    if (this.aplicarGastosJudiciales3Pct) {
      const base =
        (Number(this.aportesDevengados) || 0) +
        (Number(this.actualizaciones) || 0);
      this.gastosJudiciales = Number((base * 0.03).toFixed(2));
    } else {
      this.gastosJudiciales = 0;
    }
    this.sincronizarMontoTotalDesdeDesglose(true);
  }

  alCambiarDesgloseDeuda(): void {
    if (this.aplicarGastosJudiciales3Pct) {
      const base =
        (Number(this.aportesDevengados) || 0) +
        (Number(this.actualizaciones) || 0);
      this.gastosJudiciales = Number((base * 0.03).toFixed(2));
    }
    this.sincronizarMontoTotalDesdeDesglose(true);
  }

  sincronizarMontoTotalDesdeDesglose(recalcularDeposito30 = true): void {
    const subtotal =
      (Number(this.aportesDevengados) || 0) +
      (Number(this.actualizaciones) || 0) +
      (Number(this.intereses) || 0) +
      (Number(this.multas) || 0) +
      (Number(this.gastosJudiciales) || 0);
    this.montoTotal = Number(subtotal.toFixed(2));
    if (recalcularDeposito30) {
      this.recalcularInicial();
    } else {
      this.recalcularCuotas(true);
    }
  }

  recalcularInicial(): void {
    const total = Number(this.montoTotal) || 0;
    const pct = Math.max(30, Number(this.porcentajeInicial) || 30);
    this.cuotaInicial = Number(((total * pct) / 100).toFixed(2));
    this.generarQrPago30();
    this.recalcularCuotas();
  }

  abrirHabilitarPlanillas(): void {
    this.vista = 'habilitar-planillas';
    if (this.empresaSeleccionada) {
      this.calcularDeudaEmpresaSeleccionada(false);
      this.cargarHabilitacionEmpresaActual();
    }
  }

  cargarHabilitacionEmpresaActual(): void {
    if (!this.empresaSeleccionada) {
      this.habilitacionEmpresaActual = null;
      return;
    }
    const empresaId = this.empresaSeleccionada.mpr_id;
    this.cotizacionesService
      .obtenerHabilitacionPlanillasEmpresa(empresaId)
      .subscribe({
        next: hab => {
          if (empresaId !== this.empresaSeleccionada?.mpr_id) return;
          this.habilitacionEmpresaActual = hab;
          this.avisoAfiliacionesCheck = Boolean(hab.avisoAfiliacionesConfirmado);
          this.observacionesHabilitacion = hab.observaciones || '';
        },
        error: () => {
          if (empresaId !== this.empresaSeleccionada?.mpr_id) return;
          this.habilitacionEmpresaActual = null;
        }
      });
  }

  abrirModalHabilitarEmpleador(): void {
    if (!this.empresaSeleccionada || this.periodosEnMoraLista.length === 0) return;
    this.modalHabilitarEmpleadorAbierto = true;
  }

  confirmarHabilitarEmpleador(): void {
    this.avisoAfiliacionesCheck = true;
    this.modalHabilitarEmpleadorAbierto = false;
    this.guardarHabilitacionEmpleador(true);
  }

  guardarHabilitacionEmpleador(habilitar: boolean): void {
    if (!this.empresaSeleccionada) return;
    if (habilitar && !this.avisoAfiliacionesCheck) {
      this.toast.advertencia(
        'Primero debe confirmar que indicó al empleador acudir a Afiliaciones para actualizar sus trabajadores/empleadores.'
      );
      return;
    }
    this.guardandoHabilitacion = true;
    const mesesRegularizables = this.detallePeriodosDeuda.length > 0
      ? this.detallePeriodosDeuda.filter(dp => !dp.planillaPresentada).map(dp => dp.periodo)
      : this.periodosEnMoraLista;

    this.cotizacionesService
      .configurarHabilitacionPlanillasEmpresa({
        empresaId: this.empresaSeleccionada.mpr_id,
        habilitado: habilitar,
        avisoAfiliacionesConfirmado: this.avisoAfiliacionesCheck,
        mesesHabilitados: mesesRegularizables,
        observaciones: this.observacionesHabilitacion
      })
      .subscribe({
        next: () => {
          this.guardandoHabilitacion = false;
          this.cargarHabilitacionEmpresaActual();
          if (habilitar) {
            this.toast.exito(
              `Empleador ${this.empresaSeleccionada?.mpr_razon_social} HABILITADO para subir planillas de los meses adeudados (COT-01 bloqueado hasta pagar toda la tabla de amortización).`
            );
          } else {
            this.toast.advertencia(`Se deshabilitó la subida de planillas para ${this.empresaSeleccionada?.mpr_razon_social}.`);
          }
        },
        error: err => {
          this.guardandoHabilitacion = false;
          this.toast.error(err?.error?.error?.message || 'No se pudo actualizar la habilitación.');
        }
      });
  }

  async verPlanillaEmpleador(dp: NonNullable<ConveniosPage['planillaEnVistaPrevia']>): Promise<void> {
    this.cerrarVistaPlanillaEmpleador();
    this.planillaEnVistaPrevia = dp;
    this.cargandoVisorPlanilla = true;
    this.errorVisorPlanilla = '';

    try {
      let datosPdf: DatosDocumentosPortalPdf | null = null;

      // 1) Si existe expediente en Gestión de Planillas (subido por Portal), usar su expediente oficial idéntico
      if (dp.codigoTramite) {
        try {
          const declaracion = await firstValueFrom(this.gestionPlanillasService.buscar(dp.codigoTramite));
          if (declaracion?.id) {
            const respuesta = await firstValueFrom(this.emisionDocumental.ventanilla(declaracion.id, 'PLANILLA_SUELDOS'));
            const archivo = this.emisionDocumental.archivo(respuesta, 'Planilla_Sueldos.pdf');
            this.visorPlanillaBlobUrl = URL.createObjectURL(archivo.blob);
            this.visorPlanillaNombreArchivo = archivo.nombre;
            this.visorPlanillaPdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.visorPlanillaBlobUrl);
            return;
          }
        } catch {
          // Si no existe en gestión-planillas, continuar al respaldo desde PlanillaSalarios en BD
        }
      }

      // 2) Respaldo: cargar PlanillaSalarios completa (con nómina de trabajadores) desde BD y armar el PDF oficial
      if (!datosPdf && this.empresaSeleccionada && dp.planillaId) {
        const planilla = await firstValueFrom(
          this.cotizacionesService.obtenerPlanilla(this.empresaSeleccionada.mpr_id, dp.planillaId)
        );
        datosPdf = this.construirDatosPdfDesdePlanillaBd(planilla, dp);
      }

      if (!datosPdf) {
        this.errorVisorPlanilla = 'No se encontró el detalle de la planilla en la base de datos.';
        return;
      }

      const { doc, nombreArchivo } = await this.portalPdfService.construirDocumento('PLANILLA_SUELDOS', datosPdf);
      this.portalPdfService.marcarPrevisualizacion(doc);
      const blob = doc.output('blob');
      this.visorPlanillaBlobUrl = URL.createObjectURL(blob);
      this.visorPlanillaNombreArchivo = 'Borrador_' + nombreArchivo;
      this.visorPlanillaPdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.visorPlanillaBlobUrl);
    } catch {
      this.errorVisorPlanilla = 'No se pudo abrir la planilla.';
    } finally {
      this.cargandoVisorPlanilla = false;
    }
  }

  descargarPlanillaEnVisor(): void {
    if (!this.visorPlanillaBlobUrl) return;
    const a = document.createElement('a');
    a.href = this.visorPlanillaBlobUrl;
    a.download = this.visorPlanillaNombreArchivo || 'Planilla_Sueldos.pdf';
    a.click();
  }

  cerrarVistaPlanillaEmpleador(): void {
    if (this.visorPlanillaBlobUrl) {
      URL.revokeObjectURL(this.visorPlanillaBlobUrl);
      this.visorPlanillaBlobUrl = null;
    }
    this.visorPlanillaPdfUrl = null;
    this.visorPlanillaNombreArchivo = '';
    this.errorVisorPlanilla = '';
    this.cargandoVisorPlanilla = false;
    this.planillaEnVistaPrevia = null;
  }

  private construirDatosPdfDesdePlanillaBd(
    planilla: PlanillaSalarios,
    dp: NonNullable<ConveniosPage['planillaEnVistaPrevia']>
  ): DatosDocumentosPortalPdf {
    const mesesNombres = [
      '', 'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
      'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
    ];
    const smn = 3300;
    const gestion = Number(planilla.pls_periodo_gestion || new Date().getFullYear());
    const mes = Number(planilla.pls_periodo_mes || 1);
    const nombreMes = mesesNombres[mes] || String(mes);
    const detalles = planilla.detalles || [];

    const trabajadores: TrabajadorPdfItem[] = detalles.map(d => {
      const haberBasico = Number(d.dap_haber_basico ?? d.haberBasico ?? 0);
      const totalGanado = Number(d.dap_total_ganado ?? d.totalGanado ?? haberBasico);
      const otrosBonos = Math.max(0, Number((totalGanado - haberBasico).toFixed(2)));
      const esMenorSmn = Boolean(d.dap_es_menor_smn ?? d.esMenorSmn ?? totalGanado < smn);
      const diferenciaSmn = Number(d.dap_diferencia_smn ?? d.diferenciaSmn ?? (esMenorSmn ? Math.max(0, smn - totalGanado) : 0));
      const aporteDiferencia10 = Number(d.dap_aporte_diferencia_10 ?? Number((diferenciaSmn * 0.1).toFixed(2)));
      const aporteTotalTrabajador = Number(d.dap_aporte_total_trabajador ?? d.dap_monto_aporte ?? Number(((totalGanado + diferenciaSmn) * 0.1).toFixed(2)));
      const afp = Number((totalGanado * 0.1271).toFixed(2));
      const liquidoPagable = Number(Math.max(0, totalGanado - afp).toFixed(2));

      return {
        ci: d.dap_ci_trabajador || d.ciTrabajador || '',
        apellidosNombres: d.dap_nombre_trabajador || d.nombreTrabajador || '',
        cargo: d.dap_cargo || 'TRABAJADOR',
        diasPagados: 30,
        haberBasico,
        bonoAntiguedad: 0,
        otrosBonos,
        totalGanado,
        afp,
        totalDescuentos: afp,
        liquidoPagable,
        tipoPersonal: 'PERMANENTE',
        esMenorSmn,
        diferenciaSmn,
        aporteDiferencia10,
        aporteTotalTrabajador
      };
    });

    const trabajadoresBajoSmn = trabajadores.filter(t => t.esMenorSmn);
    const totalHaberBasico = Number(trabajadores.reduce((s, t) => s + t.haberBasico, 0).toFixed(2));
    const totalOtrosBonos = Number(trabajadores.reduce((s, t) => s + t.otrosBonos, 0).toFixed(2));
    const totalGanadoGlobal = Number(
      (planilla.pls_total_ganado_planilla ?? trabajadores.reduce((s, t) => s + t.totalGanado, 0)).toFixed(2)
    );
    const totalDiferenciaSmn = Number(
      (planilla.pls_total_diferencia_smn ?? trabajadores.reduce((s, t) => s + t.diferenciaSmn, 0)).toFixed(2)
    );
    const totalAfp1271 = Number(trabajadores.reduce((s, t) => s + t.afp, 0).toFixed(2));
    const totalLiquidoPagable = Number(trabajadores.reduce((s, t) => s + t.liquidoPagable, 0).toFixed(2));
    const totalConsolidadoAporte = Number(
      (planilla.pls_total_aporte_consolidado ?? planilla.pls_total_aporte ?? dp.aporteDevengado ?? 0).toFixed(2)
    );
    const importeTotal = Number((dp.subtotal || totalConsolidadoAporte).toFixed(2));
    const emp = this.empresaSeleccionada;
    const fechaPres = planilla.pls_fecha_presentacion
      ? new Date(planilla.pls_fecha_presentacion).toLocaleDateString('es-BO')
      : new Date().toLocaleDateString('es-BO');

    return {
      codigoTramiteCut: dp.codigoTramite || `PLS-${planilla.pls_id}`,
      gestion,
      mes,
      nombreMes,
      fechaDeclaracionTexto: fechaPres,
      empresa: {
        razonSocial: emp?.mpr_razon_social || '',
        numeroPatronal: this.numeroPatronal || 'S/N',
        nit: emp?.mpr_nit || '',
        tipoEmpresa: emp?.mpr_sector || 'PRIVADA',
        email: '',
        telefono: emp?.mpr_telefono || '',
        zona: emp?.mpr_direccion || ''
      },
      representanteLegal: {
        nombre: this.empleadorACargo || emp?.mpr_representante_legal || 'REPRESENTANTE LEGAL',
        ci: ''
      },
      tipoTramiteCot01: 'PLANILLA ENDEUDAMIENTO (COT-01 BLOQUEADO)',
      smnVigente: smn,
      trabajadores,
      trabajadoresBajoSmn,
      totales: {
        totalHaberBasico,
        totalBonoAntiguedad: 0,
        totalOtrosBonos,
        totalGanadoGlobal,
        totalDiferenciaSmn,
        subtotalPlanillaDiferencia: Number((totalGanadoGlobal + totalDiferenciaSmn).toFixed(2)),
        totalAfp1271,
        totalDescuentosGlobal: totalAfp1271,
        totalLiquidoPagable,
        totalConsolidadoAporte
      },
      seccionC: {
        permanentes: { nro: trabajadores.length, totalPlanilla: totalGanadoGlobal, importe: Number((totalGanadoGlobal * 0.1).toFixed(2)) },
        eventuales: { nro: 0, totalPlanilla: 0, importe: 0 },
        rentistas: { nro: 0, totalPlanilla: 0, importe: 0 },
        voluntarios: { nro: 0, totalPlanilla: 0, importe: 0 },
        diferenciaSmn: { nro: trabajadoresBajoSmn.length, totalPlanilla: totalDiferenciaSmn, importe: Number((totalDiferenciaSmn * 0.1).toFixed(2)) },
        totalCotizaciones: { nro: trabajadores.length, totalPlanilla: Number((totalGanadoGlobal + totalDiferenciaSmn).toFixed(2)), importe: totalConsolidadoAporte }
      },
      mora: {
        esPeriodoEnMora: (dp.diasMora || 0) > 0,
        regionalMora: 'LA PAZ',
        fechaObligacionFormal: dp.fechaVencimiento || '',
        fechaPago: this.fechaReporte || new Date().toISOString().slice(0, 10),
        fechaAnteriorPago: this.fechaAnteriorReporte || '',
        diasRetraso: dp.diasMora || 0,
        tasaInteresAnual: this.tasaInteresAnual || 0,
        ufvFechaObligacion: null,
        ufvFechaAnteriorPago: this.ufvReporte || null,
        factorUfv: 1,
        aporteBase: dp.aporteDevengado || totalConsolidadoAporte,
        aporteActualizado: Number(((dp.aporteDevengado || 0) + (dp.actualizacionUfv || 0)).toFixed(2)),
        actualizacionUfv: dp.actualizacionUfv || 0,
        intereses: dp.interes || 0,
        multa10Interes: dp.multa || 0,
        cotizacionUltimaActualizada: 0,
        multa1PorcientoPlazo: 0,
        totalRecargos: Number(((dp.actualizacionUfv || 0) + (dp.interes || 0) + (dp.multa || 0)).toFixed(2)),
        totalLiquidacion: importeTotal
      },
      importeTotalACancelar: importeTotal,
      importeTotalEnLetras: numeroALetras(importeTotal)
    };
  }

  pasarATablaAmortizacionDesdePlanillas(): void {
    if (!this.todasPlanillasSubidasPorEmpleador) {
      this.toast.advertencia(
        `El empleador aún debe subir las planillas pendientes (${this.periodosPendientesSubidaTexto}) antes de entrar a la Tabla de Amortización.`
      );
      return;
    }
    this.vista = 'nuevo-convenio';
    if (this.empresaSeleccionada) {
      this.calcularDeudaEmpresaSeleccionada(true);
    }
  }

  irARecepcionConvenioActivo(): void {
    const id = this.convenioVigenteActivo?.id;
    this.vista = 'listado';
    if (id) {
      const encontrado = this.conveniosRegistrados.find(c => c.cvp_id === id);
      if (encontrado) {
        this.verDetalleConvenio(encontrado);
        const cuotaPendiente = (encontrado.cuotas || []).find(c => c.estado === 'PENDIENTE');
        if (cuotaPendiente) {
          this.iniciarPagoCuota(cuotaPendiente);
        }
        return;
      }
    }
    this.cargarConvenios();
  }

  confirmarEstadoJudicial(enJudicial: boolean): void {
    if (!this.empresaSeleccionada) return;
    if (this.convenioVigenteActivo) {
      this.toast.error(
        `Esta empresa ya tiene el Plan de Pagos vigente ${this.convenioVigenteActivo.numeroConvenio}. No puede acceder a otro.`
      );
      return;
    }
    if (!enJudicial && !this.todasPlanillasSubidasPorEmpleador) {
      this.toast.advertencia(
        `Faltan planillas por subir del empleador (${this.periodosPendientesSubidaTexto}). Primero habilite al empleador y espere a que suba sus planillas.`
      );
      return;
    }
    this.enProcesoJudicial = enJudicial;
    this.estadoJudicialConfirmado = enJudicial ? 'judicial' : 'libre';
    if (enJudicial) {
      this.toast.error(
        `Bloqueado: Se confirmó que ${this.empresaSeleccionada.mpr_razon_social} está en Proceso Judicial. No puede acogerse a Plan de Pagos.`
      );
    } else {
      this.toast.exito(
        `Verificado: ${this.empresaSeleccionada.mpr_razon_social} no está en Proceso Judicial. Puede continuar con la Tabla de Amortizaciones.`
      );
    }
  }

  generarQrPago30(): void {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0) {
      this.qrPago30DataUrl = '';
      return;
    }
    const payload = [
      'CSCRA|CONVENIO_DS25714|PAGO_30_INICIAL',
      'ENTIDAD=Caja de Salud de Caminos y R.A.',
      `BANCO=${this.bancoDepositoInicial}`,
      'CUENTA=1-0000000',
      `EMPRESA=${this.empresaSeleccionada.mpr_razon_social}`,
      `NIT=${this.empresaSeleccionada.mpr_nit}`,
      `PATRONAL=${this.numeroPatronal || 'S/N'}`,
      'MONEDA=BOB',
      `IMPORTE_EXACTO=${this.cuotaInicial.toFixed(2)}`,
      `FECHA_LIMITE=${this.fechaLimiteQr || this.fechaDepositoInicial}`,
      'SOLO_30_PCT=SI'
    ].join('\n');

    const qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    const svg = qr.createSvgTag(4, 2);
    this.qrPago30DataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private calcularPascuaUtc(anio: number): Date {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(anio, mes - 1, dia, 12, 0, 0));
  }

  private obtenerFeriadosBoliviaPorAnio(anio: number): Map<string, string> {
    const mapa = new Map<string, string>();
    const fijos: Array<[number, number, string]> = [
      [1, 1, 'Año Nuevo'],
      [1, 22, 'Día del Estado Plurinacional'],
      [5, 1, 'Día del Trabajo'],
      [6, 21, 'Año Nuevo Andino Amazónico'],
      [8, 6, 'Día de la Independencia'],
      [11, 2, 'Todos Santos'],
      [12, 25, 'Navidad']
    ];
    for (const [mes, dia, nombre] of fijos) {
      const fecha = new Date(Date.UTC(anio, mes - 1, dia, 12, 0, 0));
      const iso = fecha.toISOString().slice(0, 10);
      mapa.set(iso, nombre);
      // Normativa boliviana (D.S. 2750): feriado en domingo se traslada al lunes siguiente
      if (fecha.getUTCDay() === 0) {
        const lunes = new Date(fecha.getTime() + 86400000);
        mapa.set(lunes.toISOString().slice(0, 10), `${nombre} (trasladado a lunes)`);
      }
    }

    const pascua = this.calcularPascuaUtc(anio);
    const sumarDias = (base: Date, dias: number) =>
      new Date(base.getTime() + dias * 86400000).toISOString().slice(0, 10);
    mapa.set(sumarDias(pascua, -48), 'Carnaval (Lunes)');
    mapa.set(sumarDias(pascua, -47), 'Carnaval (Martes)');
    mapa.set(sumarDias(pascua, -2), 'Viernes Santo');
    mapa.set(sumarDias(pascua, 60), 'Corpus Christi');
    return mapa;
  }

  private ajustarADiaHabilBolivia(anio: number, mesIndex0: number, diaBase1a25: number): {
    fechaIso: string;
    diaSemanaTexto: string;
    ajustada: boolean;
    motivo: string;
  } {
    const nombresDias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const diaSeguro = Math.min(25, Math.max(1, Math.floor(Number(diaBase1a25) || 15)));
    let cursor = new Date(Date.UTC(anio, mesIndex0, diaSeguro, 12, 0, 0));
    const isoOriginal = cursor.toISOString().slice(0, 10);
    const motivos: string[] = [];

    for (let guard = 0; guard < 10; guard++) {
      const dow = cursor.getUTCDay();
      const iso = cursor.toISOString().slice(0, 10);
      const feriados = this.obtenerFeriadosBoliviaPorAnio(cursor.getUTCFullYear());
      const nombreFeriado = feriados.get(iso);

      if (dow === 6) {
        if (!motivos.includes('Sábado')) motivos.push('Sábado');
        cursor = new Date(cursor.getTime() + 86400000);
        continue;
      }
      if (dow === 0) {
        if (!motivos.includes('Domingo')) motivos.push('Domingo');
        cursor = new Date(cursor.getTime() + 86400000);
        continue;
      }
      if (nombreFeriado) {
        motivos.push(`Feriado: ${nombreFeriado}`);
        cursor = new Date(cursor.getTime() + 86400000);
        continue;
      }
      break;
    }

    const fechaFinal = cursor.toISOString().slice(0, 10);
    const dowFinal = cursor.getUTCDay();
    return {
      fechaIso: fechaFinal,
      diaSemanaTexto: nombresDias[dowFinal] || '',
      ajustada: fechaFinal !== isoOriginal,
      motivo:
        fechaFinal !== isoOriginal
          ? `Día ${diaSeguro} inhábil (${motivos.join(' / ')}) → pasa a ${nombresDias[dowFinal]}`
          : ''
    };
  }

  private sincronizarParametrosInicioCuotasDesdeReporte(): void {
    const baseStr = this.fechaReporte || new Date().toISOString().slice(0, 10);
    const dBase = new Date(`${baseStr}T12:00:00Z`);
    if (!this.diaBasePagoMensual || this.diaBasePagoMensual < 1 || this.diaBasePagoMensual > 25) {
      this.diaBasePagoMensual = Math.min(25, Math.max(1, dBase.getUTCDate()));
    }
    const sigMes = new Date(Date.UTC(dBase.getUTCFullYear(), dBase.getUTCMonth() + 1, 1, 12, 0, 0));
    const ymMinimo = sigMes.toISOString().slice(0, 7);
    if (!this.mesInicioCuotas) {
      this.mesInicioCuotas = ymMinimo;
    }
    if (!this.fechaPrimeraCuotaElegida) {
      const [anioIni, mesIni] = this.mesInicioCuotas.split('-').map(Number);
      const primeraHabil = this.ajustarADiaHabilBolivia(anioIni, (mesIni || 1) - 1, this.diaBasePagoMensual);
      this.fechaPrimeraCuotaElegida = primeraHabil.fechaIso;
    }
  }

  alCambiarDiaBasePagoMensual(nuevoDia: number | string): void {
    const raw = String(nuevoDia ?? '').trim();
    if (!raw) {
      this.errorFechaCuotaRango = '⚠ Ingrese un día válido entre el 1 y el 25 de cada mes.';
      this.cuotasSimuladas = [];
      return;
    }
    const dia = Math.floor(Number(raw));
    this.diaBasePagoMensual = dia;
    if (Number.isNaN(dia) || dia < 1 || dia > 25) {
      this.errorFechaCuotaRango = `⚠ No puede elegir el día ${dia || raw}. Solo se permite del 1 al 25 de cada mes (por febrero); elija otra fecha.`;
      this.cuotasSimuladas = [];
      return;
    }
    this.errorFechaCuotaRango = '';
    this.fechasPagoPersonalizadas = [];
    if (!this.fechaPrimeraCuotaElegida || !this.mesInicioCuotas) {
      this.sincronizarParametrosInicioCuotasDesdeReporte();
    }
    this.recalcularCuotas(false);
  }

  alCambiarFechaPrimeraCuota(fechaStr: string): void {
    const limpio = String(fechaStr || '').trim();
    this.fechaPrimeraCuotaElegida = limpio;
    if (!limpio || !/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
      return;
    }
    const [anio, mes, diaElegido] = limpio.split('-').map(Number);
    if (!anio || anio < 1900 || anio > 2100 || !mes || mes < 1 || mes > 12 || !diaElegido || diaElegido < 1 || diaElegido > 31) {
      return;
    }

    const claveIso = `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(diaElegido).padStart(2, '0')}`;
    const fechaLegible = `${String(diaElegido).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`;

    // 1. Evaluar feriado nacional de Bolivia primero (sin desfase UTC)
    const feriados = this.obtenerFeriadosBoliviaPorAnio(anio);
    const nombreFeriado = feriados.get(claveIso);
    if (nombreFeriado) {
      this.diaBasePagoMensual = diaElegido;
      this.errorFechaCuotaRango = `El ${fechaLegible} es feriado (${nombreFeriado}). Seleccione un día hábil entre el 1 y el 25.`;
      return;
    }

    // 2. Evaluar fin de semana (sábado o domingo)
    const fechaUtc = new Date(Date.UTC(anio, mes - 1, diaElegido, 12, 0, 0));
    const dow = fechaUtc.getUTCDay();
    if (dow === 0 || dow === 6) {
      const nombreDia = dow === 0 ? 'domingo' : 'sábado';
      this.diaBasePagoMensual = diaElegido;
      this.errorFechaCuotaRango = `El ${fechaLegible} es ${nombreDia} (día inhábil). Seleccione un día hábil entre el 1 y el 25.`;
      return;
    }

    // 3. Evaluar rango permitido (día 1 al 25)
    if (diaElegido < 1 || diaElegido > 25) {
      this.diaBasePagoMensual = diaElegido;
      this.errorFechaCuotaRango = 'La fecha de 1ª cuota debe estar entre el día 1 y el 25 del mes.';
      return;
    }

    this.errorFechaCuotaRango = '';
    this.mesInicioCuotas = `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
    this.diaBasePagoMensual = diaElegido;
    this.fechasPagoPersonalizadas = [];
    this.recalcularCuotas(false);
  }

  recalcularCuotas(conservarFechasPersonalizadas = false): void {
    if (this.errorFechaCuotaRango || this.diaBasePagoMensual < 1 || this.diaBasePagoMensual > 25) {
      this.cuotasSimuladas = [];
      return;
    }
    const total = Number(this.montoTotal) || 0;
    const inicial = Number(this.cuotaInicial) || 0;
    const saldo = Number(Math.max(0, total - inicial).toFixed(2));
    const nRaw = Math.floor(Number(this.numeroCuotas) || 0);
    if (nRaw <= 0 || saldo <= 0) {
      this.cuotasSimuladas = [];
      return;
    }
    const n = Math.min(60, nRaw);
    const r = (Number(this.tasaInteresMensual) || 1.0) / 100; // 0.01 (1% mensual D.S. 25714)
    const ufv = Number(this.ufvReporte) > 0 ? Number(this.ufvReporte) : 2.5407;

    if (!this.fechaPrimeraCuotaElegida || !this.mesInicioCuotas) {
      this.sincronizarParametrosInicioCuotasDesdeReporte();
    }

    if (!conservarFechasPersonalizadas && this.fechasPagoPersonalizadas.length !== n) {
      this.fechasPagoPersonalizadas = [];
    }

    this.cuotasSimuladas = [];
    if (saldo <= 0) {
      return;
    }

    let saldoActual = saldo;

    // Fórmula exacta del Excel CSC: (IMPORTE_TOTAL * 0.01) / (1 - (1 + 0.01)^-n)
    const cuotaMensualExacta = r > 0 ? (saldo * r) / (1 - Math.pow(1 + r, -n)) : saldo / n;
    const cuotaMensualRedondeada = Number(cuotaMensualExacta.toFixed(2));
    const cuotaUfvFija = Number((cuotaMensualExacta / ufv).toFixed(2));

    const [anioIni, mesIni] = (this.mesInicioCuotas || '').split('-').map(Number);
    const anioArranque = anioIni || new Date().getUTCFullYear();
    const mesArranque0 = (mesIni || 1) - 1;

    for (let i = 1; i <= n; i++) {
      const interes = Number((saldoActual * r).toFixed(2));
      const capital = Number((cuotaMensualExacta - interes).toFixed(2));
      const totalCuota = cuotaMensualRedondeada;
      const saldoFinal = Math.max(0, Number((saldoActual - capital).toFixed(2)));

      const infoHabil = this.ajustarADiaHabilBolivia(
        anioArranque,
        mesArranque0 + (i - 1),
        this.diaBasePagoMensual
      );

      this.cuotasSimuladas.push({
        numero: i,
        fechaPago: infoHabil.fechaIso,
        diaSemanaTexto: infoHabil.diaSemanaTexto,
        ajustadaPorHabil: infoHabil.ajustada,
        motivoAjusteHabil: infoHabil.motivo,
        saldoInicial: Number(saldoActual.toFixed(2)),
        capital,
        interes,
        totalCuota,
        totalCuotaExacta: Number(cuotaMensualExacta.toFixed(6)),
        cuotaUfv: cuotaUfvFija,
        saldoFinal
      });

      saldoActual = saldoFinal;
    }
  }

  get saldoInsoluto(): number {
    return Number(Math.max(0, Number(this.montoTotal) - Number(this.cuotaInicial)).toFixed(2));
  }

  get valorCuotaMensual(): number {
    return this.cuotasSimuladas.length > 0 ? this.cuotasSimuladas[0].totalCuota : 0;
  }

  get valorCuotaUfvMensual(): number {
    return this.cuotasSimuladas.length > 0 ? this.cuotasSimuladas[0].cuotaUfv : 0;
  }

  get totalInteresesSimulados(): number {
    return Number(this.cuotasSimuladas.reduce((acc, c) => acc + c.interes, 0).toFixed(2));
  }

  get totalCapitalSimulado(): number {
    return Number(this.cuotasSimuladas.reduce((acc, c) => acc + c.capital, 0).toFixed(2));
  }

  get totalCuotasBsSimulado(): number {
    return Number(this.cuotasSimuladas.reduce((acc, c) => acc + c.totalCuotaExacta, 0).toFixed(2));
  }

  get totalCuotasUfvSimulado(): number {
    return Number(this.cuotasSimuladas.reduce((acc, c) => acc + c.cuotaUfv, 0).toFixed(2));
  }

  guardarConvenio(): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa deudora');
      return;
    }
    if (this.convenioVigenteActivo) {
      this.toast.error(
        `La empresa ya cuenta con el Plan de Pagos vigente ${this.convenioVigenteActivo.numeroConvenio}. No puede crear otro.`
      );
      return;
    }
    if (this.estadoJudicialConfirmado !== 'libre' || this.enProcesoJudicial) {
      this.toast.error(
        'Debe confirmar previamente que la empresa NO se encuentra en Proceso Judicial antes de guardar el convenio.'
      );
      return;
    }
    if (!this.todasPlanillasFisicasCotejadas) {
      this.toast.advertencia(
        'El empleador debe haber subido las planillas de los meses adeudados y usted debe marcarlas como «Cotejada con Físico (Correcta)» antes de guardar.'
      );
      return;
    }
    if (this.montoTotal <= 0) {
      this.toast.advertencia('La empresa seleccionada no tiene deuda liquidada mayor a cero');
      return;
    }
    const min30 = Number((this.montoTotal * 0.3).toFixed(2));
    if (Math.abs(Number(this.cuotaInicial) - min30) > 0.05) {
      this.toast.advertencia(`El depósito inicial debe ser exactamente el 30% (Bs ${min30})`);
      return;
    }
    if (!this.nroComprobanteInicial.trim()) {
      this.toast.advertencia(
        'Debe registrar el N° de Comprobante / Boleta Bancaria del depósito del 30% inicial en el Formulario de Pago.'
      );
      return;
    }
    if (!/^\d+$/.test(this.nroComprobanteInicial.trim())) {
      this.toast.advertencia('El N° de Comprobante debe contener únicamente números (sin letras ni símbolos).');
      return;
    }

    this.guardando = true;
    const datos = {
      empresaId: this.empresaSeleccionada.mpr_id,
      numeroPatronal: this.numeroPatronal,
      fechaReporte: this.fechaReporte,
      fechaAnteriorReporte: this.fechaAnteriorReporte,
      ufvReporte: Number(this.ufvReporte),
      tasaInteresAnual: Number(this.tasaInteresAnual),
      aportesDevengados: Number(this.aportesDevengados),
      actualizaciones: Number(this.actualizaciones),
      intereses: Number(this.intereses),
      multas: Number(this.multas),
      gastosJudiciales: Number(this.gastosJudiciales),
      montoTotal: Number(this.montoTotal),
      fechaDepositoInicial: this.fechaDepositoInicial,
      bancoDepositoInicial: this.bancoDepositoInicial,
      nroComprobanteInicial: this.nroComprobanteInicial.trim(),
      validarReciboBancario: true,
      porcentajeDepositoInicial: Number(this.porcentajeInicial),
      cuotaInicial: Number(this.cuotaInicial),
      numeroCuotas: Number(this.numeroCuotas),
      tasaInteresMensual: Number(this.tasaInteresMensual),
      fechasPago: this.cuotasSimuladas.map(c => c.fechaPago),
      notaPeriodoDeuda: this.notaPeriodoDeuda,
      notaCargoNumero: this.notaCargoNumero,
      citeInformeTecnico: this.citeInformeTecnico.trim(),
      hojaRuta: this.hojaRuta.trim(),
      fechaHojaRuta: this.fechaHojaRuta,
      numeroReciboOficial: this.numeroReciboOficial.trim(),
      fechaReciboOficial: this.fechaReciboOficial,
      matriculaSeprec: this.matriculaSeprec.trim(),
      testimonioPoder: this.testimonioPoder.trim(),
      testimonioConstitucion: this.testimonioConstitucion.trim(),
      requisitosPresentados: this.requisitosInformeChecklist.filter(r => r.checked).map(r => r.label),
      lugarFechaPie: this.lugarFechaPie,
      observaciones: this.observaciones,
      enProcesoJudicial: this.enProcesoJudicial,
      planillasFisicasVerificadas: this.planillasFisicasVerificadas
    };

    this.cotizacionesService.crearConvenio(datos).subscribe({
      next: conv => {
        this.guardando = false;
        if (this.empresaSeleccionada) {
          this.limpiarEstadoQrEmpresa(this.empresaSeleccionada.mpr_id);
        }
        this.ordenPago30Generada = false;
        this.pago30ConfirmadoBanco = false;
        this.qrVencido = false;
        this.toast.exito(
          `Convenio ${conv.cvp_numero_convenio} suscrito · Bloqueo Médico Preventivo LEVANTADO automáticamente`
        );
        this.vista = 'listado';
        this.cargarConvenios();
        this.verDetalleConvenio(conv);
      },
      error: err => {
        this.guardando = false;
        const msg = err?.error?.error?.message || 'No se pudo registrar el convenio de pago';
        this.toast.error(msg);
      }
    });
  }

  descargarExcelSimulacionActual(): void {
    if (!this.empresaSeleccionada || this.montoTotal <= 0) {
      this.toast.advertencia('La empresa debe tener deuda liquidada para exportar la Tabla de Amortizaciones');
      return;
    }
    this.exportandoExcel = true;
    const payload = {
      empresaNombre: this.empresaSeleccionada.mpr_razon_social,
      nit: this.empresaSeleccionada.mpr_nit,
      numeroPatronal: this.numeroPatronal,
      fechaReporte: this.fechaReporte,
      fechaAnteriorReporte: this.fechaAnteriorReporte,
      ufvReporte: Number(this.ufvReporte),
      tasaInteresAnual: Number(this.tasaInteresAnual),
      numeroCuotas: Number(this.numeroCuotas),
      aportesDevengados: Number(this.aportesDevengados),
      actualizaciones: Number(this.actualizaciones),
      intereses: Number(this.intereses),
      multas: Number(this.multas),
      gastosJudiciales: Number(this.gastosJudiciales),
      fechaDepositoInicial: this.fechaDepositoInicial,
      cuotaInicial: Number(this.cuotaInicial),
      cuotas: this.cuotasSimuladas.map(c => ({
        numeroCuota: c.numero,
        fechaVencimiento: c.fechaPago
      })),
      notaPeriodoDeuda: this.notaPeriodoDeuda,
      notaCargoNumero: this.notaCargoNumero,
      lugarFechaPie: this.lugarFechaPie
    };

    this.cotizacionesService.exportarExcelTablaAmortizacion(payload).subscribe({
      next: blob => {
        this.exportandoExcel = false;
        this.dispararDescargaArchivo(
          blob,
          `TABLA_AMORTIZACIONES_DS25714_${payload.nit}_${this.fechaReporte}.xlsx`
        );
        this.toast.exito('Tabla de Amortizaciones D.S. 25714 exportada a Excel (.xlsx)');
      },
      error: () => {
        this.exportandoExcel = false;
        this.toast.error('No se pudo exportar la Tabla de Amortizaciones a Excel');
      }
    });
  }

  descargarExcelConvenioGuardado(convenio: ConvenioPago): void {
    this.exportandoExcel = true;
    this.cotizacionesService.exportarExcelConvenioPorId(convenio.cvp_id).subscribe({
      next: blob => {
        this.exportandoExcel = false;
        this.dispararDescargaArchivo(blob, `TABLA_AMORTIZACIONES_${convenio.cvp_numero_convenio}.xlsx`);
        this.toast.exito(`Excel de ${convenio.cvp_numero_convenio} descargado`);
      },
      error: () => {
        this.exportandoExcel = false;
        this.toast.error('Error al descargar el Excel del convenio');
      }
    });
  }

  private dispararDescargaArchivo(blob: Blob, nombreArchivo: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }

  imprimirTablaAmortizacionOficialPdf(convenio?: ConvenioPago): void {
    if (convenio) {
      void this.imprimirEmision('convenios/' + convenio.cvp_id + '/documentos/amortizacion', 'Tabla-amortizacion.pdf');
      return;
    }
    const simulacion = escaparDatosHtml({
      meta: {
        empresaNombre: this.empresaSeleccionada?.mpr_razon_social || '',
        nit: this.empresaSeleccionada?.mpr_nit || '',
        numeroPatronal: this.numeroPatronal,
        fechaReporte: this.fechaReporte,
        fechaAnteriorReporte: this.fechaAnteriorReporte,
        ufvReporte: this.ufvReporte,
        tasaInteresAnual: this.tasaInteresAnual,
        aportesDevengados: this.aportesDevengados,
        actualizaciones: this.actualizaciones,
        intereses: this.intereses,
        multas: this.multas,
        gastosJudiciales: this.gastosJudiciales,
        fechaDepositoInicial: this.fechaDepositoInicial,
        cuotaInicial: this.cuotaInicial,
        notaPeriodoDeuda: this.notaPeriodoDeuda,
        notaCargoNumero: this.notaCargoNumero
      },
      cuotas: this.cuotasSimuladas
    });
    this.abrirVentanaImpresion(tablaAmortizacionHtml(undefined, undefined, simulacion), true);
  }

  verDetalleConvenio(convenio: ConvenioPago): void {
    this.convenioSeleccionado = convenio;
    this.cuotaEnPago = null;
    this.cargandoDetalleConvenio = true;

    this.cotizacionesService.obtenerConvenio(convenio.cvp_id).subscribe({
      next: detalle => {
        this.convenioSeleccionado = detalle;
        this.cargandoDetalleConvenio = false;
      },
      error: () => {
        this.cargandoDetalleConvenio = false;
      }
    });
  }

  cerrarDetalleConvenio(): void {
    this.convenioSeleccionado = null;
    this.cuotaEnPago = null;
  }

  contarCuotasPagadas(convenio: ConvenioPago): number {
    return (convenio.cuotas || []).filter(c => c.estado === 'PAGADA').length;
  }

  puedePagarCuota(cuota: CuotaConvenio): boolean {
    if (!this.convenioSeleccionado || this.convenioSeleccionado.cvp_estado !== 'VIGENTE') {
      return false;
    }
    if (cuota.estado === 'PAGADA') return false;
    const cuotas = this.convenioSeleccionado.cuotas || [];
    const pendienteAnterior = cuotas.find(
      c => Number(c.numeroCuota) < Number(cuota.numeroCuota) && c.estado !== 'PAGADA'
    );
    return !pendienteAnterior;
  }

  iniciarPagoCuota(cuota: CuotaConvenio): void {
    if (!this.puedePagarCuota(cuota)) {
      this.toast.advertencia(
        `Orden secuencial obligatorio: debe pagar primero la cuota anterior antes de pagar la Cuota #${cuota.numeroCuota}.`
      );
      return;
    }
    this.cuotaEnPago = cuota;
    this.pagoBanco = 'Banco Unión S.A. · Cta. Fiscal N° 1-0000004928124';
    this.pagoNroComprobante = '';
    this.errorComprobanteCuota = '';
    this.pagoFecha = new Date().toISOString().slice(0, 10);
    this.pagoUfvDisponible = true;
    this.errorPagoUfv = '';
    this.pagoObservaciones = '';
    this.alCambiarFechaPagoCuota();
  }

  get todasPlanillasFisicasCotejadas(): boolean {
    if (this.detallePeriodosDeuda.length === 0) return true;
    return this.detallePeriodosDeuda.every(
      dp => Boolean(dp.planillaPresentada && this.planillasFisicasVerificadas[dp.periodo])
    );
  }

  get cantidadPlanillasPendientesDeclarar(): number {
    return this.detallePeriodosDeuda.filter(dp => !dp.planillaPresentada).length;
  }

  get cantidadPlanillasPendientesCotejo(): number {
    return this.detallePeriodosDeuda.filter(
      dp => Boolean(dp.planillaPresentada && !this.planillasFisicasVerificadas[dp.periodo])
    ).length;
  }

  toggleVerPlanillaMes(periodo: string): void {
    this.periodoPlanillaExpandido = this.periodoPlanillaExpandido === periodo ? null : periodo;
  }

  alternarCotejoFisicoPlanilla(dp: { periodo: string; planillaPresentada?: boolean }): void {
    if (!dp.planillaPresentada) {
      this.toast.advertencia(
        `El empleador aún no subió la planilla de ${dp.periodo} en el Portal del Empleador. Debe subirla y traerla en físico.`
      );
      return;
    }
    const nuevoEstado = !this.planillasFisicasVerificadas[dp.periodo];
    this.planillasFisicasVerificadas[dp.periodo] = nuevoEstado;
    if (nuevoEstado) {
      this.toast.exito(`Planilla de ${dp.periodo} verificada con físico.`);
    }
  }

  contarCuotasConvenio(): { pagadas: number; totales: number } {
    const cuotas = this.convenioSeleccionado?.cuotas || [];
    return {
      pagadas: cuotas.filter(c => c.estado === 'PAGADA').length,
      totales: cuotas.length
    };
  }

  todasCuotasConvenioPagadas(): boolean {
    const { pagadas, totales } = this.contarCuotasConvenio();
    return totales > 0 && pagadas === totales;
  }

  intentarImprimirCotConvenio(): void {
    if (!this.todasCuotasConvenioPagadas()) {
      const { pagadas, totales } = this.contarCuotasConvenio();
      this.toast.advertencia(
        `No puede imprimir el COT-01 hasta que pague todas las cuotas del Plan de Pagos (${pagadas}/${totales} pagadas).`
      );
      return;
    }
    this.toast.exito('Todas las cuotas están pagadas. El COT-01 se encuentra habilitado para su emisión.');
  }

  abrirExtensionCuota(cuota?: CuotaConvenio): void {
    this.vistaDetalleConvenio = 'extension';
    const cuotasPendientes = (this.convenioSeleccionado?.cuotas || []).filter(c => c.estado !== 'PAGADA');
    this.cuotaParaAmpliar = cuota || cuotasPendientes[0] || null;
    this.diasAmpliacion = 5;
    this.motivoAmpliacion = '';
  }

  confirmarAmpliacionCuota(): void {
    if (!this.cuotaParaAmpliar) {
      this.toast.advertencia('Seleccione una cuota pendiente o con atraso para ampliar.');
      return;
    }
    const dias = Math.floor(Number(this.diasAmpliacion) || 0);
    if (dias < 1 || dias > 10) {
      this.toast.advertencia('La ampliación por atraso no puede superar los 10 días máximo.');
      return;
    }
    this.ampliandoCuota = true;
    this.cotizacionesService
      .ampliarCuotaConvenio(this.cuotaParaAmpliar.id, dias, this.motivoAmpliacion)
      .subscribe({
        next: res => {
          this.ampliandoCuota = false;
          this.convenioSeleccionado = res.convenio;
          this.vistaDetalleConvenio = 'cuotas';
          this.toast.exito(
            `Ampliación otorgada: +${res.diasAmpliados} día(s). Nueva fecha de vencimiento: ${res.nuevaFechaVencimiento}.`
          );
          this.cargarConvenios();
        },
        error: err => {
          this.ampliandoCuota = false;
          this.toast.error(err?.error?.error?.message || 'No se pudo ampliar el plazo de la cuota.');
        }
      });
  }

  alCambiarFechaPagoCuota(): void {
    if (!this.cuotaEnPago) return;
    const f = this.pagoFecha || new Date().toISOString().slice(0, 10);
    this.cotizacionesService.consultarUfvTablaAmortizacion(f).subscribe({
      next: info => {
        if (info.ultimaFechaBcb) {
          this.fechaMaximaUfvBcb = info.ultimaFechaBcb;
        }
        if (info.ufvDisponible === false || !info.ufvDiaReporte || info.ufvDiaReporte <= 0) {
          this.pagoUfvDisponible = false;
          this.pagoUfvDiaDeposito = 0;
          this.pagoCuotaActualizadaBs = 0;
          this.pagoDiferenciaUfvBs = 0;
          this.pagoMonto = 0;
          this.errorPagoUfv =
            `⚠ Aún no tenemos la UFV oficial del BCB para el ${f}` +
            (this.fechaMaximaUfvBcb ? ` (publicada únicamente hasta el ${this.fechaMaximaUfvBcb})` : '') +
            '. Elija una fecha válida con UFV publicada.';
          return;
        }
        this.pagoUfvDisponible = true;
        this.errorPagoUfv = '';
        this.pagoUfvDiaDeposito = info.ufvDiaReporte;
        this.recalcularMontoActualizadoPagoCuota();
      },
      error: () => {
        this.pagoUfvDisponible = false;
        this.pagoUfvDiaDeposito = 0;
        this.pagoCuotaActualizadaBs = 0;
        this.pagoDiferenciaUfvBs = 0;
        this.pagoMonto = 0;
        this.errorPagoUfv = `⚠ No se pudo consultar la UFV oficial del BCB para el ${f}.`;
      }
    });
  }

  recalcularMontoActualizadoPagoCuota(): void {
    if (!this.cuotaEnPago || !this.pagoUfvDisponible || this.pagoUfvDiaDeposito <= 0) {
      this.pagoCuotaActualizadaBs = 0;
      this.pagoDiferenciaUfvBs = 0;
      this.pagoMonto = 0;
      return;
    }
    const ufvBase =
      this.cuotaEnPago.ufvBase || this.convenioSeleccionado?.metadataAmortizacion?.ufvReporte || 0;
    const cuotaUfv =
      this.cuotaEnPago.cuotaUfv || (ufvBase > 0 ? Number((Number(this.cuotaEnPago.totalCuota) / ufvBase).toFixed(2)) : 0);
    const ufvDep = Number(this.pagoUfvDiaDeposito);

    this.pagoCuotaActualizadaBs = Number((cuotaUfv * ufvDep).toFixed(2));
    this.pagoDiferenciaUfvBs = Number((this.pagoCuotaActualizadaBs - Number(this.cuotaEnPago.totalCuota)).toFixed(2));
    this.pagoMonto = this.pagoCuotaActualizadaBs;
  }

  @HostListener('document:keydown.escape')
  cerrarModalPagoCuotaConEscape(): void {
    if (this.cuotaEnPago) {
      this.cancelarPagoCuota();
    }
  }

  cancelarPagoCuota(): void {
    this.cuotaEnPago = null;
  }

  confirmarPagoCuota(): void {
    if (!this.cuotaEnPago || !this.convenioSeleccionado) return;
    if (!this.pagoUfvDisponible || this.pagoUfvDiaDeposito <= 0) {
      this.toast.advertencia(this.errorPagoUfv || 'La fecha seleccionada aún no cuenta con UFV publicada por el BCB.');
      return;
    }
    if (!this.pagoNroComprobante.trim()) {
      this.toast.advertencia('Ingrese el N° de comprobante bancario');
      return;
    }
    if (this.errorComprobanteCuota) {
      this.toast.advertencia(this.errorComprobanteCuota);
      return;
    }
    if (!this.pagoMonto || this.pagoMonto <= 0) {
      this.toast.advertencia('El monto pagado debe ser mayor a cero');
      return;
    }

    this.procesandoPagoCuota = true;
    const obsTexto = `Banco: ${this.pagoBanco} | Comp. N°: ${this.pagoNroComprobante.trim()} | UFV Depósito: ${
      this.pagoUfvDiaDeposito
    }${this.pagoObservaciones.trim() ? ' | ' + this.pagoObservaciones.trim() : ''}`;

    this.cotizacionesService
      .pagarCuota(this.cuotaEnPago.cuc_id, Number(this.pagoMonto), {
        fechaPago: this.pagoFecha,
        ufvDiaDeposito: Number(this.pagoUfvDiaDeposito),
        nroComprobante: this.pagoNroComprobante.trim(),
        observaciones: obsTexto
      })
      .subscribe({
        next: () => {
          this.procesandoPagoCuota = false;
          this.toast.exito(`Cuota #${this.cuotaEnPago?.numeroCuota} pagada y actualizada en UFV (Ley 2434)`);
          const idConv = this.convenioSeleccionado!.cvp_id;
          this.cuotaEnPago = null;
          this.cotizacionesService.obtenerConvenio(idConv).subscribe(actualizado => {
            this.convenioSeleccionado = actualizado;
          });
          this.cargarConvenios();
        },
        error: err => {
          this.procesandoPagoCuota = false;
          const msg = err?.error?.error?.message || 'Error al registrar el pago de la cuota';
          this.toast.error(msg);
        }
      });
  }

  marcarCuotaVencida(cuota: CuotaConvenio): void {
    if (!this.convenioSeleccionado) return;
    this.cotizacionesService
      .registrarIncumplimientoCuota(
        cuota.cuc_id,
        `Incumplimiento registrado en Cuota #${cuota.numeroCuota} (Vencimiento: ${cuota.fechaVencimiento})`
      )
      .subscribe({
        next: res => {
          this.convenioSeleccionado = res.convenio;
          this.cargarConvenios();
          this.cargarTitulosCoactivos();
          if (res.resueltoAutomaticamente) {
            this.toast.error(
              `CONDICIÓN RESOLUTORIA (2 cuotas incumplidas): Convenio RESUELTO, Bloqueo Médico REACTIVADO y emitido Informe Coactivo ${res.informeCoactivo?.numeroInforme || ''}`
            );
          } else {
            this.toast.advertencia(
              `Cuota #${cuota.numeroCuota} marcada como VENCIDA (1/2 incumplimientos). Un segundo incumplimiento resolverá el convenio automáticamente.`
            );
          }
        },
        error: err => {
          this.toast.error(err?.error?.error?.message || 'No se pudo registrar el incumplimiento');
        }
      });
  }

  resolverConvenio(convenio: ConvenioPago): void {
    if (
      !confirm(
        `¿Confirmar la RESOLUCIÓN del Convenio ${convenio.cvp_numero_convenio} por incumplimiento (D.S. 25714)?\n\nEsto reactivará automáticamente el Bloqueo Médico Preventivo (solo emergencias) y emitirá el Informe de Proceso Coactivo por el saldo insoluto de Bs ${convenio.cvp_saldo_insoluto}.`
      )
    ) {
      return;
    }

    this.cotizacionesService
      .resolverConvenioPorIncumplimiento(
        convenio.cvp_id,
        `Resolución de Convenio ${convenio.cvp_numero_convenio} por incumplimiento de cuotas o mora en aportes corrientes (D.S. 25714)`
      )
      .subscribe({
        next: res => {
          this.convenioSeleccionado = res.convenio;
          this.cargarConvenios();
          this.cargarTitulosCoactivos();
          this.toast.error(
            `Convenio ${convenio.cvp_numero_convenio} RESUELTO · Bloqueo Médico REACTIVADO · Informe Coactivo ${res.informeCoactivo.numeroInforme} emitido`
          );
        },
        error: err => {
          this.toast.error(err?.error?.error?.message || 'No se pudo resolver el convenio');
        }
      });
  }

  private claveStorageQr(empresaId: number): string {
    return `integra_qr_pago30_empresa_${empresaId}`;
  }

  private guardarEstadoQrEmpresa(): void {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0) return;
    const fechaVenc = (this.fechaLimiteQr || this.fechaDepositoInicial || new Date().toISOString().slice(0, 10)).slice(0, 10);
    this.fechaVencimientoQr = fechaVenc;
    this.qrVencido = false;
    const registro = {
      empresaId: this.empresaSeleccionada.mpr_id,
      razonSocial: this.empresaSeleccionada.mpr_razon_social,
      nit: this.empresaSeleccionada.mpr_nit || '',
      cuotaInicial: this.cuotaInicial,
      montoTotal: this.montoTotal,
      aportesDevengados: this.aportesDevengados,
      actualizaciones: this.actualizaciones,
      intereses: this.intereses,
      multas: this.multas,
      gastosJudiciales: this.gastosJudiciales,
      fechaReporteQr: this.fechaReporte,
      fechaDepositoInicial: this.fechaDepositoInicial,
      fechaVencimientoQr: fechaVenc,
      empleadorACargo: this.empleadorACargo,
      numeroCuotas: this.numeroCuotas,
      planillasFisicasVerificadas: { ...this.planillasFisicasVerificadas },
      fechaGeneracion: new Date().toISOString()
    };
    try {
      localStorage.setItem(this.claveStorageQr(this.empresaSeleccionada.mpr_id), JSON.stringify(registro));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  get tramitesEnEsperaVisibles() {
    if (this.empresaSeleccionada) {
      if (this.convenioVigenteActivo) return [];
      return this.tramitesEnEsperaVoucher.filter(t => t.empresaId === this.empresaSeleccionada!.mpr_id);
    }
    return this.tramitesEnEsperaVoucher;
  }

  get tramitesEnEsperaVoucher(): Array<{
    empresaId: number;
    razonSocial: string;
    nit: string;
    cuotaInicial: number;
    fechaVencimientoQr: string;
  }> {
    const lista: Array<{
      empresaId: number;
      razonSocial: string;
      nit: string;
      cuotaInicial: number;
      fechaVencimientoQr: string;
    }> = [];
    const hoy = new Date().toISOString().slice(0, 10);
    const prefijo = 'integra_qr_pago30_empresa_';
    const empresasConConvenioVigente = new Set(
      this.conveniosRegistrados.filter(c => c.cvp_estado === 'VIGENTE').map(c => Number(c.cvp_empresa_id))
    );
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(prefijo)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const saved = JSON.parse(raw);
        const empId = Number(saved?.empresaId);
        const fechaVenc = String(saved?.fechaVencimientoQr || '').slice(0, 10);
        if (!empId || !fechaVenc || hoy > fechaVenc) continue;
        if (empresasConConvenioVigente.has(empId)) continue;
        const empObj = this.empresas.find(e => e.mpr_id === empId);
        lista.push({
          empresaId: empId,
          razonSocial: saved.razonSocial || empObj?.mpr_razon_social || `Empresa #${empId}`,
          nit: saved.nit || empObj?.mpr_nit || '',
          cuotaInicial: Number(saved.cuotaInicial || 0),
          fechaVencimientoQr: fechaVenc
        });
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
    return lista;
  }

  dejarEnEsperaYAtenderOtraEmpresa(): void {
    const nombre = this.empresaSeleccionada?.mpr_razon_social || 'la empresa';
    this.guardarEstadoQrEmpresa();
    this.empresaSeleccionada = null;
    this.estadoJudicialConfirmado = 'libre';
    this.enProcesoJudicial = false;
    this.convenioVigenteActivo = null;
    this.ordenPago30Generada = false;
    this.qrVencido = false;
    this.qrPago30DataUrl = '';
    this.pago30ConfirmadoBanco = false;
    this.nroComprobanteInicial = '';
    this.montoDepositadoInicial = null;
    this.numeroCuotas = 0;
    this.cuotasSimuladas = [];
    this.detallePeriodosDeuda = [];
    this.periodosEnMoraLista = [];
    this.periodosEnMoraDetectados = 0;
    this.toast.exito(
      `Trámite de ${nombre} guardado en espera de voucher del 30%. Puede atender a otra empresa y retomarlo en 1 clic cuando vuelva del banco.`
    );
  }

  retomarTramiteConVoucher(empresaId: number): void {
    const emp = this.empresas.find(e => e.mpr_id === empresaId);
    if (!emp) {
      this.toast.advertencia('No se encontró la empresa en el padrón cargado.');
      return;
    }
    this.retomarDirectoAlCargar = true;
    this.irARegistroDepositoAlCargar = true;
    this.seleccionarEmpresaConvenio(emp);
    this.toast.exito(`Retomando trámite de ${emp.mpr_razon_social}. Registre el N° de Depósito en el Paso 3.2 y elija las cuotas en el Paso 4.`);
  }

  private desplazarARegistroDeposito(): void {
    setTimeout(() => {
      const bloque = document.getElementById('paso32-registro-deposito');
      if (bloque) {
        bloque.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => {
        const input = document.getElementById('input-nro-deposito-30') as HTMLInputElement | null;
        if (input) input.focus({ preventScroll: true });
      }, 320);
    }, 180);
  }

  private restaurarEstadoQrEmpresa(empresaId: number): void {
    try {
      const raw = localStorage.getItem(this.claveStorageQr(empresaId));
      if (!raw) {
        this.ordenPago30Generada = false;
        this.qrVencido = false;
        this.fechaVencimientoQr = '';
        return;
      }
      const saved = JSON.parse(raw);
      const hoy = new Date().toISOString().slice(0, 10);
      const fechaVenc = String(saved?.fechaVencimientoQr || '').slice(0, 10);
      if (!fechaVenc) return;

      this.fechaVencimientoQr = fechaVenc;
      if (hoy > fechaVenc) {
        // El QR venció después de la fecha límite
        this.qrVencido = true;
        this.ordenPago30Generada = false;
        this.pago30ConfirmadoBanco = false;
        this.qrPago30DataUrl = '';
      } else {
        // QR vigente para ese día exacto: restaurar liquidación y UFV de esa fecha
        this.qrVencido = false;
        this.ordenPago30Generada = true;
        this.pago30ConfirmadoBanco = true;
        this.fechaLimiteQr = fechaVenc;
        this.fechaDepositoInicial = fechaVenc;
        this.fechaReporte = fechaVenc;
        if (Number(saved.montoTotal) > 0 && Number(saved.cuotaInicial) > 0) {
          this.aportesDevengados = Number(saved.aportesDevengados ?? this.aportesDevengados);
          this.actualizaciones = Number(saved.actualizaciones ?? this.actualizaciones);
          this.intereses = Number(saved.intereses ?? this.intereses);
          this.multas = Number(saved.multas ?? this.multas);
          this.gastosJudiciales = Number(saved.gastosJudiciales ?? this.gastosJudiciales);
          this.montoTotal = Number(saved.montoTotal);
          this.cuotaInicial = Number(saved.cuotaInicial);
        }
        this.montoDepositadoInicial = this.cuotaInicial > 0 ? this.cuotaInicial : Number(saved.cuotaInicial || 0);
        if (saved.empleadorACargo) {
          this.empleadorACargo = saved.empleadorACargo;
        }
        if (saved.planillasFisicasVerificadas && typeof saved.planillasFisicasVerificadas === 'object') {
          this.planillasFisicasVerificadas = { ...saved.planillasFisicasVerificadas };
        }
        if (Number(saved.numeroCuotas) > 0 && this.numeroCuotas < 1) {
          this.numeroCuotas = Number(saved.numeroCuotas);
        }
        this.generarQrPago30();
        this.recalcularCuotas();
      }
    } catch {
      this.ordenPago30Generada = false;
      this.qrVencido = false;
    }
  }

  private limpiarEstadoQrEmpresa(empresaId: number): void {
    try {
      localStorage.removeItem(this.claveStorageQr(empresaId));
    } catch {
      // Ignorar
    }
  }

  generarOrdenPago30SoloQr(): void {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0) return;
    const hoy = new Date().toISOString().slice(0, 10);
    this.fechaLimiteQr = this.fechaDepositoInicial || this.fechaReporte || hoy;
    this.ordenPago30Generada = true;
    this.pago30ConfirmadoBanco = true;
    if (!this.montoDepositadoInicial || this.montoDepositadoInicial <= 0) {
      this.montoDepositadoInicial = this.cuotaInicial;
    }
    this.guardarEstadoQrEmpresa();
    this.toast.exito(
      `Orden de Depósito habilitada para la Cta. Fiscal N° ${this.numeroCuentaFiscalPrueba} (válida el ${this.fechaVencimientoQr}). Registre el N° de Depósito cuando vuelva del banco.`
    );
  }

  confirmarPago30EnBanco(): void {
    if (this.qrVencido) {
      this.toast.error('La Orden de Depósito está vencida por cambio de UFV. Genere una nueva orden con la fecha actual.');
      return;
    }
    this.pago30ConfirmadoBanco = true;
  }

  soloDigitosComprobante(valor: string, destino: 'inicial' | 'cuota', inputEl?: HTMLInputElement): void {
    const limpio = String(valor || '').replace(/\D+/g, '');
    if (inputEl && inputEl.value !== limpio) {
      inputEl.value = limpio;
    }
    if (destino === 'inicial') {
      const cambio = this.nroComprobanteInicial !== limpio;
      this.nroComprobanteInicial = limpio;
      if (cambio) {
        this.validarComprobanteEnTiempoReal(limpio, 'inicial');
      }
    } else {
      const cambio = this.pagoNroComprobante !== limpio;
      this.pagoNroComprobante = limpio;
      if (cambio) {
        this.validarComprobanteEnTiempoReal(limpio, 'cuota');
      }
    }
  }

  private validarComprobanteEnTiempoReal(limpio: string, destino: 'inicial' | 'cuota'): void {
    if (destino === 'inicial') {
      if (this.checkCompInicialTimer) clearTimeout(this.checkCompInicialTimer);
      if (!limpio) {
        this.errorComprobanteInicial = '';
        return;
      }
      const nitEmp = String(this.empresaSeleccionada?.mpr_nit || '').replace(/\D+/g, '');
      const patEmp = String(this.numeroPatronal || '').replace(/\D+/g, '');
      if ((nitEmp && limpio === nitEmp) || (patEmp && limpio === patEmp)) {
        this.errorComprobanteInicial =
          '⚠ Ese número corresponde al NIT o N° Patronal del empleador. Ingrese el N° real de la Boleta Bancaria.';
        return;
      }
      const seq = ++this.checkCompInicialSeq;
      const empId = this.empresaSeleccionada?.mpr_id || null;
      this.checkCompInicialTimer = setTimeout(() => {
        this.cotizacionesService.verificarComprobanteConvenio(limpio, empId).subscribe({
          next: res => {
            if (seq !== this.checkCompInicialSeq) return;
            this.errorComprobanteInicial = res.disponible ? '' : res.mensaje;
          },
          error: () => {}
        });
      }, 220);
      return;
    }

    if (this.checkCompCuotaTimer) clearTimeout(this.checkCompCuotaTimer);
    if (!limpio) {
      this.errorComprobanteCuota = '';
      return;
    }
    const empConv = this.empresas.find(e => e.mpr_id === Number(this.convenioSeleccionado?.cvp_empresa_id));
    const nitConv = String(empConv?.mpr_nit || this.convenioSeleccionado?.metadataAmortizacion?.nit || '').replace(/\D+/g, '');
    const patConv = String(this.convenioSeleccionado?.metadataAmortizacion?.numeroPatronal || '').replace(/\D+/g, '');
    if ((nitConv && limpio === nitConv) || (patConv && limpio === patConv)) {
      this.errorComprobanteCuota =
        '⚠ Ese número corresponde al NIT o N° Patronal del empleador. Ingrese el N° real de la Boleta Bancaria.';
      return;
    }
    const seq = ++this.checkCompCuotaSeq;
    const empId = Number(this.convenioSeleccionado?.cvp_empresa_id) || null;
    this.checkCompCuotaTimer = setTimeout(() => {
      this.cotizacionesService.verificarComprobanteConvenio(limpio, empId).subscribe({
        next: res => {
          if (seq !== this.checkCompCuotaSeq) return;
          this.errorComprobanteCuota = res.disponible ? '' : res.mensaje;
        },
        error: () => {}
      });
    }, 220);
  }

  async imprimirFormularioPago30Pdf(): Promise<void> {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0 || this.emitiendoDocumento) return;
    const hoy = new Date().toISOString().slice(0, 10);
    if (!this.ordenPago30Generada && (!this.fechaDepositoInicial || this.fechaDepositoInicial < hoy)) {
      this.fechaDepositoInicial = hoy;
    }
    this.fechaLimiteQr = this.fechaDepositoInicial || this.fechaReporte || hoy;
    const emp = this.empresaSeleccionada;
    const nitLimpio = String(emp.mpr_nit || 'empresa').replace(/[^a-zA-Z0-9_-]/g, '');
    const fmt = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    this.emitiendoDocumento = true;
    try {
      const ruta = 'convenios/empresas/' + emp.mpr_id + '/documentos/orden-inicial';
      const respuesta = await firstValueFrom(this.emisionDocumental.cotizaciones(ruta, {
        fechaReporte: this.fechaReporte,
        fechaDepositoInicial: this.fechaDepositoInicial,
        numeroCuotas: Math.max(0, Math.floor(Number(this.numeroCuotas) || 0)),
        importeInicial: this.cuotaInicial
      }));
      const archivo = this.emisionDocumental.archivo(respuesta, `Orden-Deposito-30-${nitLimpio}.pdf`);
      if (!this.ordenPago30Generada) {
        this.ordenPago30Generada = true;
        this.guardarEstadoQrEmpresa();
      }
      this.pago30ConfirmadoBanco = true;
      if (!this.montoDepositadoInicial || this.montoDepositadoInicial <= 0) {
        this.montoDepositadoInicial = this.cuotaInicial;
      }
      this.cerrarVisorDocConvenio();
      const rawUrl = window.URL.createObjectURL(archivo.blob);
      this.visorDocConvenio = {
        titulo: `Orden de Depósito 30% Inicial · ${emp.mpr_razon_social}`,
        subtitulo: `Cuenta Fiscal N° ${this.numeroCuentaFiscalPrueba} (${this.bancoDepositoInicial}) · Bs ${fmt(this.cuotaInicial)}`,
        url: this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl),
        rawUrl,
        blob: archivo.blob,
        nombreArchivo: archivo.nombre,
        esPdf: true
      };
    } catch (error) {
      const detalle = error instanceof HttpErrorResponse && error.error instanceof Blob
        ? await error.error.text().then(texto => JSON.parse(texto)?.error?.message as string | undefined).catch(() => undefined)
        : undefined;
      this.toast.error(detalle || 'No se pudo emitir la Orden de Depósito del 30%.');
    } finally {
      this.emitiendoDocumento = false;
    }
  }

  cerrarVisorDocConvenio(): void {
    if (this.visorDocConvenio?.rawUrl) {
      window.URL.revokeObjectURL(this.visorDocConvenio.rawUrl);
    }
    this.visorDocConvenio = null;
  }

  descargarVisorDocConvenio(): void {
    if (!this.visorDocConvenio) return;
    const a = document.createElement('a');
    a.href = this.visorDocConvenio.rawUrl;
    a.download = this.visorDocConvenio.nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  private abrirVentanaImpresion(html: string, _autoPrint = false): void {
    // Limpiar cualquier script de auto-impresión que en navegadores embebidos (Antigravity/Electron)
    // dispara el diálogo "Esta aplicación no admite la vista previa de impresión"
    const htmlLimpio = html.replace(/<script>[\s\S]*?<\/script>/gi, '');
    const matchTitle = htmlLimpio.match(/<title>(.*?)<\/title>/i);
    const titulo = matchTitle ? matchTitle[1] : 'Vista Previa Oficial de Documento';
    this.cerrarVisorDocConvenio();
    const blob = new Blob([htmlLimpio], { type: 'text/html;charset=utf-8' });
    const rawUrl = window.URL.createObjectURL(blob);
    this.visorDocConvenio = {
      titulo,
      subtitulo: 'Vista previa en pantalla · Caja de Salud de Caminos y R.A.',
      url: this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl),
      rawUrl,
      blob,
      nombreArchivo: `${titulo.replace(/[^a-zA-Z0-9_-]+/g, '_')}.html`,
      esPdf: false
    };
  }

  async imprimirOrdenDepositoCuotaPdf(): Promise<void> {
    if (!this.cuotaEnPago || !this.convenioSeleccionado || this.emitiendoDocumento) return;
    if (!this.pagoUfvDisponible || this.pagoUfvDiaDeposito <= 0) {
      this.toast.advertencia(this.errorPagoUfv || 'Seleccione una fecha con UFV oficial publicada por el BCB.');
      return;
    }
    const conv = this.convenioSeleccionado;
    const cuota = this.cuotaEnPago;
    const emp = this.empresas.find(e => e.mpr_id === conv.cvp_empresa_id);
    const razon = conv.metadataAmortizacion?.empresaNombre || emp?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = conv.metadataAmortizacion?.nit || emp?.mpr_nit || 'S/N';
    const nitLimpio = String(nit).replace(/[^a-zA-Z0-9_-]/g, '');
    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    this.emitiendoDocumento = true;
    try {
      const ruta = `convenios/${conv.cvp_id}/cuotas/${cuota.id}/documentos/orden-deposito`;
      const respuesta = await firstValueFrom(this.emisionDocumental.cotizaciones(ruta, { fechaPago: this.pagoFecha }));
      const archivo = this.emisionDocumental.archivo(respuesta, `Orden-Cuota-${cuota.numeroCuota}-${nitLimpio}.pdf`);
      this.cerrarVisorDocConvenio();
      const rawUrl = window.URL.createObjectURL(archivo.blob);
      this.visorDocConvenio = {
        titulo: `Orden de Depósito — Cuota #${cuota.numeroCuota} (${conv.cvp_numero_convenio})`,
        subtitulo: `${razon} · Monto exacto UFV del ${this.pagoFecha}: Bs ${fmt(this.pagoCuotaActualizadaBs)}`,
        url: this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl),
        rawUrl,
        blob: archivo.blob,
        nombreArchivo: archivo.nombre,
        esPdf: true
      };
    } catch (error) {
      const detalle = error instanceof HttpErrorResponse && error.error instanceof Blob
        ? await error.error.text().then(texto => JSON.parse(texto)?.error?.message as string | undefined).catch(() => undefined)
        : undefined;
      this.toast.error(detalle || 'No se pudo emitir la Orden de Depósito en el registro documental.');
    } finally {
      this.emitiendoDocumento = false;
    }
  }

  imprimirReciboCuotaPdf(cuota: CuotaConvenio): void {
    if (!this.convenioSeleccionado) return;
    const id = this.convenioSeleccionado.cvp_id;
    void this.imprimirEmision('convenios/' + id + '/cuotas/' + cuota.id + '/documentos/recibo', 'Recibo-cuota.pdf');
  }

  imprimirNotaAvisoPdf(aviso: NotaAvisoCoactiva): void {
    void this.imprimirEmision('notas-aviso/' + aviso.id + '/documento', 'Nota-aviso.pdf');
  }


  imprimirNotaCargoPdf(cargo: NotaCargoCoactiva): void {
    void this.imprimirEmision('notas-cargo/' + cargo.id + '/documento', 'Nota-cargo.pdf');
  }


  imprimirInformeCoactivoPdf(informe: InformeProcesoCoactivo): void {
    void this.imprimirEmision('informes-coactivos/' + informe.id + '/documento', 'Informe-coactivo.pdf');
  }

  modalInformeTecnicoAbierto = false;
  guardandoInformeTecnico = false;
  convenioInformeTecnico: ConvenioPago | null = null;
  formInformeTecnico = {
    citeInformeTecnico: '',
    hojaRuta: '',
    fechaHojaRuta: new Date().toISOString().slice(0, 10),
    numeroReciboOficial: '',
    fechaReciboOficial: new Date().toISOString().slice(0, 10),
    numeroDepositoInicial: '',
    notaCargoNumero: '',
    matriculaSeprec: '',
    testimonioPoder: '',
    testimonioConstitucion: '',
    requisitos: [] as Array<{ id: string; label: string; checked: boolean }>
  };

  imprimirInformeTecnicoPdf(convenio: ConvenioPago): void {
    const meta = convenio.metadataAmortizacion;
    const fechaBase = String(meta?.fechaReporte || convenio.cvp_fecha_suscripcion || new Date().toISOString()).slice(0, 10);
    const gestion = fechaBase.slice(0, 4);
    const guardados = new Set((meta?.requisitosPresentados || []).map(r => r.toLowerCase()));
    this.convenioInformeTecnico = convenio;
    this.formInformeTecnico = {
      citeInformeTecnico: meta?.citeInformeTecnico || `DGE/DNSEG/COT-LP OFICINA NACIONAL/CONVENIO/INF. Nº${String(convenio.cvp_id).padStart(3, '0')}/${gestion}`,
      hojaRuta: meta?.hojaRuta || '',
      fechaHojaRuta: String(meta?.fechaHojaRuta || fechaBase).slice(0, 10),
      numeroReciboOficial: meta?.numeroReciboOficial || '',
      fechaReciboOficial: String(meta?.fechaReciboOficial || meta?.fechaDepositoInicial || fechaBase).slice(0, 10),
      numeroDepositoInicial: meta?.numeroDepositoInicial || '',
      notaCargoNumero: meta?.notaCargoNumero || '',
      matriculaSeprec: meta?.matriculaSeprec || '',
      testimonioPoder: meta?.testimonioPoder || '',
      testimonioConstitucion: meta?.testimonioConstitucion || '',
      requisitos: this.requisitosInformeChecklist.map(r => ({
        ...r,
        checked: guardados.size > 0 ? guardados.has(r.label.toLowerCase()) : true
      }))
    };
    this.modalInformeTecnicoAbierto = true;
  }

  cerrarModalInformeTecnico(): void {
    this.modalInformeTecnicoAbierto = false;
    this.convenioInformeTecnico = null;
  }

  async guardarYEmitirInformeTecnicoPdf(): Promise<void> {
    if (!this.convenioInformeTecnico || this.guardandoInformeTecnico) return;
    const conv = this.convenioInformeTecnico;
    this.guardandoInformeTecnico = true;
    try {
      const actualizado = await firstValueFrom(
        this.cotizacionesService.actualizarInformeTecnicoConvenio(conv.cvp_id, {
          citeInformeTecnico: this.formInformeTecnico.citeInformeTecnico.trim(),
          hojaRuta: this.formInformeTecnico.hojaRuta.trim(),
          fechaHojaRuta: this.formInformeTecnico.fechaHojaRuta,
          numeroReciboOficial: this.formInformeTecnico.numeroReciboOficial.trim(),
          fechaReciboOficial: this.formInformeTecnico.fechaReciboOficial,
          numeroDepositoInicial: this.formInformeTecnico.numeroDepositoInicial.trim(),
          notaCargoNumero: this.formInformeTecnico.notaCargoNumero.trim(),
          matriculaSeprec: this.formInformeTecnico.matriculaSeprec.trim(),
          testimonioPoder: this.formInformeTecnico.testimonioPoder.trim(),
          testimonioConstitucion: this.formInformeTecnico.testimonioConstitucion.trim(),
          requisitosPresentados: this.formInformeTecnico.requisitos.filter(r => r.checked).map(r => r.label)
        })
      );
      this.conveniosRegistrados = this.conveniosRegistrados.map(item =>
        item.cvp_id === actualizado.cvp_id ? { ...item, ...actualizado } : item
      );
      if (this.convenioSeleccionado?.cvp_id === actualizado.cvp_id) {
        this.convenioSeleccionado = { ...this.convenioSeleccionado, ...actualizado };
      }
      this.cerrarModalInformeTecnico();
      await this.imprimirEmision(
        'convenios/' + conv.cvp_id + '/documentos/informe-tecnico',
        `Informe-Tecnico-${conv.cvp_numero_convenio}.pdf`
      );
    } catch (err: unknown) {
      const msg = (err as { error?: { error?: { message?: string } } })?.error?.error?.message;
      this.toast.error(msg || 'No se pudieron guardar los datos del Informe Técnico.');
    } finally {
      this.guardandoInformeTecnico = false;
    }
  }

  get kardexCobroConceptos(): Array<{
    clave: string;
    concepto: string;
    montoBs: number;
    esDescuento?: boolean;
    esTotal?: boolean;
    normaLegal: string;
    formula: string;
    explicacion: string;
  }> {
    const conv = this.convenioSeleccionado;
    const meta = conv?.metadataAmortizacion;
    if (!conv || !meta) return [];
    const tasaAnual = Number(meta.tasaInteresAnual || 0.0999);
    const items: Array<{
      clave: string;
      concepto: string;
      montoBs: number;
      esDescuento?: boolean;
      esTotal?: boolean;
      normaLegal: string;
      formula: string;
      explicacion: string;
    }> = [
      {
        clave: 'aportes',
        concepto: 'Aportes Patronales Devengados (10% + Nivelación SMN)',
        montoBs: Number(meta.aportesDevengados || 0),
        normaLegal: 'Código de Seguridad Social (Ley 14/12/1956) · D.S. 05315 Arts. 436 y 438 · D.L. 11477 · D.L. 13214 (Ley 006) · R.A. ASUSS N° 035/2026',
        formula: '10% Total Ganado + 10% Diferencia (SMN Bs 3.300 - Haber Básico)',
        explicacion:
          'Corresponde al 10% obligatorio sobre las planillas salariales adeudadas dentro del plazo de 30 días de vencido el mes (Art. 436 D.S. 05315), incluyendo nivelación al Salario Mínimo Nacional cuando corresponde (o por tasación si existe Informe Coactivo).'
      },
      {
        clave: 'actualizaciones',
        concepto: 'Mantenimiento de Valor / Actualización UFV',
        montoBs: Number(meta.actualizaciones || 0),
        normaLegal: 'Ley N° 2434 (21/12/2002) · D.S. N° 25714 Art. 2 par. I inc. b)',
        formula: 'Aporte Devengado × ((UFV Fecha Corte / UFV Vencimiento) - 1)',
        explicacion:
          'Actualización y mantenimiento de valor por la variación diaria de la Unidad de Fomento a la Vivienda (UFV) publicada por el BCB desde el vencimiento de cada período en mora hasta la fecha de liquidación.'
      },
      {
        clave: 'intereses',
        concepto: `Intereses por Mora (${(tasaAnual * 100).toFixed(2)}% anual BCB)`,
        montoBs: Number(meta.intereses || 0),
        normaLegal: 'D.S. N° 25714 (23/03/2000) Art. 2 par. I inc. a) · Tasa Activa Referencial BCB',
        formula: 'Aporte Actualizado × (Tasa Anual / 360) × Días de Mora',
        explicacion:
          'Interés equivalente a la tasa activa bancaria comercial promedio nominal publicada por el BCB, aplicado día a día por pago fuera de término.'
      },
      {
        clave: 'multas',
        concepto: 'Multas Legales (10% s/Interés + 1% No Presentación)',
        montoBs: Number(meta.multas || 0),
        normaLegal: 'D.S. N° 25714 Art. 2 par. I incs. c) y e) · Reglamento Interno de Cotizaciones CSCyRA',
        formula: '10% sobre Intereses (inc. c) + 1% sobre Aportes por entrega fuera de 30 días (inc. e)',
        explicacion:
          'Multa equivalente al 10% de los intereses devengados (inc. c) y/o multa igual al 1% mensual por incumplimiento en la entrega de planillas dentro de los 30 días de vencido el mes (inc. e).'
      },
      {
        clave: 'gastos_judiciales',
        concepto: 'Gastos Administrativos / Coactivos (3% Nota de Cargo)',
        montoBs: Number(meta.gastosJudiciales || 0),
        normaLegal: 'Reglamento de Cobranza Coactiva CSCyRA / D.S. 25714',
        formula: '3% sobre Subtotal Liquidado cuando existe Nota de Cargo o Proceso Coactivo',
        explicacion:
          'Recargo procesal aplicado cuando la deuda cuenta con Nota de Cargo emitida o derivación a cobranza coactiva.'
      },
      {
        clave: 'deposito_30',
        concepto: 'Menos: Depósito Inicial Obligatorio (30%) ya Pagado',
        montoBs: -Math.abs(Number(conv.cvp_cuota_inicial || 0)),
        esDescuento: true,
        normaLegal: 'D.S. N° 25714 (Art. de Suscripción de Convenio)',
        formula: '30% × Subtotal Deuda Liquidada',
        explicacion:
          'Pago inicial obligatorio del 30% depositado en Banco Unión S.A. para formalizar el Plan de Pagos; se descuenta del total adeudado.'
      },
      {
        clave: 'saldo_amortizar',
        concepto: 'Importe Total por Amortizar (70% en Cuotas)',
        montoBs: Number(meta.importeTotalFinanciar || 0),
        esTotal: true,
        normaLegal: 'D.S. N° 25714 (Tabla de Amortización en Bs y UFVs)',
        formula: 'Subtotal Deuda Liquidada - Depósito Inicial 30%',
        explicacion:
          'Saldo de capital que el empleador adeuda y amortiza en cuotas mensuales iguales en UFVs con interés mensual del 1% (0.01).'
      }
    ];
    return items.filter(i => i.esTotal || i.esDescuento || Math.abs(i.montoBs) > 0);
  }

  get kardexCobroCuotasPendientes(): CuotaConvenio[] {
    return (this.convenioSeleccionado?.cuotas || []).filter(c => c.estado !== 'PAGADA');
  }

  get kardexPagadosMovimientos(): Array<{
    tipo: 'INICIAL_30' | 'CUOTA';
    titulo: string;
    fechaPago: string;
    comprobante: string;
    ufvBase: number;
    ufvDeposito: number;
    capitalBs: number;
    interesBs: number;
    diferenciaUfvBs: number;
    totalPagadoBs: number;
    acumuladoBs: number;
    cuota?: CuotaConvenio;
  }> {
    const conv = this.convenioSeleccionado;
    if (!conv) return [];
    const meta = conv.metadataAmortizacion;
    const ufvBaseDefault = Number(meta?.ufvReporte || 0);
    const movimientos: Array<{
      tipo: 'INICIAL_30' | 'CUOTA';
      titulo: string;
      fechaPago: string;
      comprobante: string;
      ufvBase: number;
      ufvDeposito: number;
      capitalBs: number;
      interesBs: number;
      diferenciaUfvBs: number;
      totalPagadoBs: number;
      acumuladoBs: number;
      cuota?: CuotaConvenio;
    }> = [];

    let acumulado = 0;
    const inicial = Number(conv.cvp_cuota_inicial || 0);
    if (inicial > 0) {
      acumulado += inicial;
      movimientos.push({
        tipo: 'INICIAL_30',
        titulo: 'Depósito Inicial Obligatorio (30%)',
        fechaPago: String(meta?.fechaDepositoInicial || conv.cvp_fecha_suscripcion || '').slice(0, 10),
        comprobante: 'Banco Unión S.A. · Cta. 1-0000004928124',
        ufvBase: ufvBaseDefault,
        ufvDeposito: ufvBaseDefault,
        capitalBs: inicial,
        interesBs: 0,
        diferenciaUfvBs: 0,
        totalPagadoBs: inicial,
        acumuladoBs: Number(acumulado.toFixed(2))
      });
    }

    const cuotasPagadas = (conv.cuotas || [])
      .filter(c => c.estado === 'PAGADA')
      .sort((a, b) => a.numeroCuota - b.numeroCuota);

    for (const c of cuotasPagadas) {
      const pagado = Number(c.montoPagado || c.cuotaActualizadaBs || c.totalCuota || 0);
      const difUfv = Number(c.diferenciaUfvBs ?? (pagado - Number(c.totalCuota || 0)));
      acumulado += pagado;
      movimientos.push({
        tipo: 'CUOTA',
        titulo: `Cuota #${c.numeroCuota} de ${conv.cvp_numero_cuotas}`,
        fechaPago: String(c.fechaPago || c.fechaVencimiento || '').slice(0, 10),
        comprobante: String(c.observaciones || 'Verificado en Ventanilla CSCyRA'),
        ufvBase: Number(c.ufvBase || ufvBaseDefault),
        ufvDeposito: Number(c.ufvDiaDeposito || c.ufvBase || ufvBaseDefault),
        capitalBs: Number(c.capitalCuota || 0),
        interesBs: Number(c.interesCuota || 0),
        diferenciaUfvBs: difUfv,
        totalPagadoBs: pagado,
        acumuladoBs: Number(acumulado.toFixed(2)),
        cuota: c
      });
    }

    return movimientos;
  }

  get totalPagadoKardex(): number {
    const movs = this.kardexPagadosMovimientos;
    return movs.length ? movs[movs.length - 1].acumuladoBs : 0;
  }

  get totalCapitalAmortizadoKardex(): number {
    return (this.convenioSeleccionado?.cuotas || [])
      .filter(c => c.estado === 'PAGADA')
      .reduce((acc, c) => acc + Number(c.capitalCuota || 0), 0);
  }

  get saldoPorAmortizarKardex(): number {
    const total = Number(this.convenioSeleccionado?.metadataAmortizacion?.importeTotalFinanciar || 0);
    return Math.max(0, Number((total - this.totalCapitalAmortizadoKardex).toFixed(2)));
  }

  abrirMotivoCobroConcepto(item: {
    concepto: string;
    montoBs: number;
    normaLegal: string;
    formula: string;
    explicacion: string;
  }): void {
    const conv = this.convenioSeleccionado;
    const meta = conv?.metadataAmortizacion;
    if (!conv) return;
    this.kardexMotivoSeleccionado = {
      titulo: item.concepto,
      subtitulo: `Convenio ${conv.cvp_numero_convenio} · ${this.obtenerNombreEmpresa(conv.cvp_empresa_id)}`,
      normaLegal: item.normaLegal,
      montoBs: Math.abs(item.montoBs),
      formula: item.formula,
      explicacion: item.explicacion,
      periodos: meta?.notaPeriodoDeuda || 'Períodos en mora incluidos en la liquidación del convenio',
      respaldoCoactivo: [meta?.notaCargoNumero, meta?.citeInformeTecnico, meta?.hojaRuta].filter(Boolean).join(' · ') || 'Liquidación oficial CSCyRA',
      fechaCorte: String(meta?.fechaReporte || conv.cvp_fecha_suscripcion || '').slice(0, 10),
      ufvCorte: Number(meta?.ufvReporte || 0)
    };
  }

  abrirMotivoCobroCuota(cuota: CuotaConvenio): void {
    const conv = this.convenioSeleccionado;
    const meta = conv?.metadataAmortizacion;
    if (!conv) return;
    const fmt = (n: number) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    this.kardexMotivoSeleccionado = {
      titulo: `Cuota #${cuota.numeroCuota} de ${conv.cvp_numero_cuotas} (${cuota.estado})`,
      subtitulo: `Vencimiento: ${String(cuota.fechaVencimiento || '').slice(0, 10)} · ${this.obtenerNombreEmpresa(conv.cvp_empresa_id)}`,
      normaLegal: 'D.S. N° 25714 (Interés 1% mensual) + Ley N° 2434 (Actualización UFV)',
      montoBs: Number(cuota.totalCuota || 0),
      formula: `Capital Bs ${fmt(cuota.capitalCuota)} + Interés 1% Bs ${fmt(cuota.interesCuota)} = Base Bs ${fmt(cuota.totalCuota)} (${fmt(cuota.cuotaUfv || 0)} UFVs)`,
      explicacion:
        `Esta cuota amortiza Bs ${fmt(cuota.capitalCuota)} del saldo de capital inicial (Bs ${fmt(cuota.saldoInicialCuota)}) más el 1% mensual de interés de convenio. Al momento de pagar en banco se actualiza según la UFV oficial del BCB del día de depósito.`,
      periodos: meta?.notaPeriodoDeuda || 'Períodos en mora del convenio',
      respaldoCoactivo: [meta?.notaCargoNumero, meta?.citeInformeTecnico].filter(Boolean).join(' · ') || 'Tabla de Amortización suscrita',
      fechaCorte: String(meta?.fechaReporte || conv.cvp_fecha_suscripcion || '').slice(0, 10),
      ufvCorte: Number(cuota.ufvBase || meta?.ufvReporte || 0)
    };
  }

  cerrarMotivoCobro(): void {
    this.kardexMotivoSeleccionado = null;
  }

  desplazarTablaCuotas(deltaX: number): void {
    const contenedor = document.getElementById('tabla-cuotas-scroll');
    if (!contenedor) return;
    contenedor.scrollBy({ left: deltaX, behavior: 'smooth' });
  }

  irAReportesMoraEmpresa(): void {
    const empresaId = this.convenioSeleccionado?.cvp_empresa_id || this.empresaSeleccionada?.mpr_id || undefined;
    this.kardexMotivoSeleccionado = null;
    void this.router.navigate(['/cotizaciones/reportes-generales/detalle-mora'], {
      queryParams: empresaId ? { empresaId, vista: 'periodos' } : undefined
    });
  }

  private async imprimirEmision(ruta: string, fichero: string, datos: object = {}, descargar = false): Promise<boolean> {
    if (this.emitiendoDocumento) return false;
    this.emitiendoDocumento = true;
    try {
      const respuesta = await firstValueFrom(this.emisionDocumental.cotizaciones(ruta, datos));
      const archivo = this.emisionDocumental.archivo(respuesta, fichero);
      if (descargar) this.emisionDocumental.descargar(archivo.blob, archivo.nombre);
      this.emisionDocumental.imprimir(archivo.blob, () => {
        this.toast.advertencia('Use el visor de PDF para imprimir el documento registrado.');
      });
      return true;
    } catch (error) {
      const detalle = error instanceof HttpErrorResponse && error.error instanceof Blob
        ? await error.error.text().then(texto => JSON.parse(texto)?.error?.message as string | undefined).catch(() => undefined)
        : undefined;
      this.toast.error(detalle || 'No se pudo emitir el PDF en el registro documental.');
      return false;
    } finally {
      this.emitiendoDocumento = false;
    }
  }
}
