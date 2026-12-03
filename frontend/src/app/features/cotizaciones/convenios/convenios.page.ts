import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import qrcode from 'qrcode-generator';
import jsPDF from 'jspdf';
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
import { datosPdfPortal } from '../planillas/documentos-portal';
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

  vista: 'listado' | 'nuevo-convenio' | 'habilitar-planillas' | 'coactiva' = 'habilitar-planillas';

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
    fechaHabilitacion: string | null;
    habilitadoPor: string;
    observaciones: string;
    cotBloqueado: boolean;
    todasCuotasPagadas: boolean;
  } | null = null;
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
      this.detallePeriodosDeuda.every(d => Boolean(d.planillaPresentada || d.calculadoPorTasacion))
    );
  }

  get periodosPendientesSubidaTexto(): string {
    return this.detallePeriodosDeuda
      .filter(d => !d.planillaPresentada && !d.calculadoPorTasacion)
      .map(d => d.periodo)
      .join(', ');
  }

  get tienePeriodosEnTasacionCoactivo(): boolean {
    return this.detallePeriodosDeuda.some(d => Boolean(d.calculadoPorTasacion));
  }

  get tienePeriodosHabilitadosRegularizar(): boolean {
    return this.detallePeriodosDeuda.some(d => !d.planillaPresentada && !d.calculadoPorTasacion);
  }

  // Sub-pestaña en Recepción de Pagos (cuotas vs extensión máx 10 días)
  vistaDetalleConvenio: 'cuotas' | 'extension' = 'cuotas';
  cuotaParaAmpliar: CuotaConvenio | null = null;
  diasAmpliacion = 5;
  motivoAmpliacion = '';
  ampliandoCuota = false;

  // Notas legales automáticas generadas desde los períodos reales de la empresa en BD
  notaPeriodoDeuda = '';
  notaCargoNumero = '';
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
  coactivaTipoTitulo: 'NOTA_AVISO' | 'NOTA_CARGO' | 'INFORME_COACTIVO' = 'NOTA_CARGO';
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
  busquedaEmpresaListado = '';
  dropdownListadoAbierto = false;
  fuenteUfvActual = '';
  sincronizandoUfvBcb = false;
  fechaMaximaUfvBcb = '';
  ufvDisponibleBcb = true;
  errorUfvBcb = '';
  private consultaUfvSeq = 0;
  busquedaEmpresaCoactiva = '';
  soloConMoraCoactiva = false;
  dropdownCoactivaAbierto = false;
  busquedaEmpresaConvenio = '';
  soloConMoraConvenio = true;
  dropdownConvenioAbierto = false;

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
    private portalPdfService: PortalDocumentosPdfService
  ) {}

  ngOnInit(): void {
    this.actualizarLugarFechaAutomatico();
    this.alCambiarFechaReporte();
    this.cargarEmpresas();
    this.cargarResumenMoraEmpresas();
    this.cargarConvenios();
    this.cargarTitulosCoactivos();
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
        if (
          this.empresas.length > 0 &&
          (!this.empresaSeleccionada || !mapa[this.empresaSeleccionada.mpr_id]?.tieneMora)
        ) {
          const primeraConMora = this.empresasFiltradasConvenio[0];
          if (primeraConMora) {
            this.seleccionarEmpresaConvenio(primeraConMora);
          }
        }
      },
      error: () => {}
    });
  }

  private filtrarYOrdenarEmpresas(termino: string, soloConMora: boolean): Empresa[] {
    const q = (termino || '').trim().toLowerCase();
    const filtradas = this.empresas.filter(emp => {
      const info = this.resumenMoraPorEmpresa[emp.mpr_id];
      if (soloConMora && !info?.tieneMora) {
        return false;
      }
      if (!q) return true;
      const patronal = (info?.numeroPatronal || '').toLowerCase();
      return (
        emp.mpr_razon_social.toLowerCase().includes(q) ||
        (emp.mpr_nit || '').toLowerCase().includes(q) ||
        patronal.includes(q)
      );
    });

    return filtradas.sort((a, b) => {
      const ma = this.resumenMoraPorEmpresa[a.mpr_id]?.tieneMora ? 1 : 0;
      const mb = this.resumenMoraPorEmpresa[b.mpr_id]?.tieneMora ? 1 : 0;
      if (mb !== ma) return mb - ma;
      return a.mpr_razon_social.localeCompare(b.mpr_razon_social);
    });
  }

  get empresasFiltradasCoactiva(): Empresa[] {
    return this.filtrarYOrdenarEmpresas(this.busquedaEmpresaCoactiva, this.soloConMoraCoactiva);
  }

  get empresasFiltradasConvenio(): Empresa[] {
    return this.filtrarYOrdenarEmpresas(this.busquedaEmpresaConvenio, true);
  }

  get empresasFiltradasListado(): Empresa[] {
    return this.filtrarYOrdenarEmpresas(this.busquedaEmpresaListado, false);
  }

  get textoEmpresaFiltroListado(): string {
    if (this.filtroEmpresaId === 'todas') return 'Todas las empresas';
    const emp = this.empresas.find(e => e.mpr_id === this.filtroEmpresaId);
    return emp ? `${emp.mpr_razon_social} (NIT: ${emp.mpr_nit})` : 'Todas las empresas';
  }

  seleccionarFiltroEmpresaListado(empresaId: number | 'todas'): void {
    this.filtroEmpresaId = empresaId;
    this.busquedaEmpresaListado = '';
    this.dropdownListadoAbierto = false;
    this.alCambiarFiltroConvenios();
  }

  cerrarDropdownListadoConRetraso(): void {
    setTimeout(() => {
      this.dropdownListadoAbierto = false;
    }, 180);
  }

  seleccionarEmpresaCoactiva(emp: Empresa): void {
    this.coactivaEmpresa = emp;
    this.busquedaEmpresaCoactiva = '';
    this.dropdownCoactivaAbierto = false;
    this.precargarMontoCoactivaEmpresa();
  }

  seleccionarEmpresaConvenio(emp: Empresa): void {
    this.empresaSeleccionada = emp;
    this.busquedaEmpresaConvenio = '';
    this.dropdownConvenioAbierto = false;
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

  cerrarDropdownCoactivaConRetraso(): void {
    setTimeout(() => {
      this.dropdownCoactivaAbierto = false;
    }, 180);
  }

  cerrarDropdownConvenioConRetraso(): void {
    setTimeout(() => {
      this.dropdownConvenioAbierto = false;
    }, 180);
  }

  alFiltrarEmpresasCoactiva(): void {
    const lista = this.empresasFiltradasCoactiva;
    if (lista.length > 0 && (!this.coactivaEmpresa || !lista.some(e => e.mpr_id === this.coactivaEmpresa?.mpr_id))) {
      this.coactivaEmpresa = lista[0];
      this.precargarMontoCoactivaEmpresa();
    }
  }

  alFiltrarEmpresasConvenio(): void {
    const lista = this.empresasFiltradasConvenio;
    if (
      lista.length > 0 &&
      (!this.empresaSeleccionada || !lista.some(e => e.mpr_id === this.empresaSeleccionada?.mpr_id))
    ) {
      this.empresaSeleccionada = lista[0];
      this.alCambiarEmpresaFormulario();
    }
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
        if (this.empresas.length > 0) {
          // Priorizar BOLIVIAN TRAFFIC SOLUTIONS S.R.L. o BICKER BOLIVIAN GROUP SRL para sus pruebas
          const bolivian = this.empresas.find(e =>
            e.mpr_razon_social.toUpperCase().includes('BOLIVIAN TRAFFIC')
          );
          const bicker = this.empresas.find(e =>
            e.mpr_razon_social.toUpperCase().includes('BICKER')
          );
          const preferida = bolivian || bicker || this.empresas[0];
          if (!this.empresaSeleccionada) {
            this.empresaSeleccionada = preferida;
            this.calcularDeudaEmpresaSeleccionada(false, true);
          }
          if (!this.coactivaEmpresa) {
            this.coactivaEmpresa = preferida;
            this.precargarMontoCoactivaEmpresa();
          }
        }
      },
      error: () => {
        this.cargandoEmpresas = false;
      }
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
    this.cargandoCoactiva = true;
    this.cotizacionesService.listarNotasAviso().subscribe({
      next: avisos => (this.notasAviso = avisos || []),
      error: () => {}
    });
    this.cotizacionesService.listarNotasCargo().subscribe({
      next: cargos => {
        this.notasCargo = cargos || [];
        this.cargandoCoactiva = false;
      },
      error: () => (this.cargandoCoactiva = false)
    });
    this.cotizacionesService.listarInformesCoactivos().subscribe({
      next: infs => (this.informesCoactivos = infs || []),
      error: () => {}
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
    this.calculandoDeudaMora = true;
    this.periodosEnMoraDetectados = 0;
    this.periodosEnMoraLista = [];

    const fechaConsulta = this.fechaReporte || new Date().toISOString().slice(0, 10);
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(empId, fechaConsulta).subscribe({
      next: desglose => {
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

  abrirVistaCoactiva(): void {
    this.vista = 'coactiva';
    this.cargarTitulosCoactivos();
    if (this.coactivaEmpresa) {
      this.precargarMontoCoactivaEmpresa();
    }
  }

  precargarMontoCoactivaEmpresa(): void {
    if (!this.coactivaEmpresa) return;
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(this.coactivaEmpresa.mpr_id).subscribe({
      next: d => {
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
      error: () => {}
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
    this.cotizacionesService
      .obtenerHabilitacionPlanillasEmpresa(this.empresaSeleccionada.mpr_id)
      .subscribe({
        next: hab => {
          this.habilitacionEmpresaActual = hab;
          this.avisoAfiliacionesCheck = Boolean(hab.avisoAfiliacionesConfirmado);
          this.observacionesHabilitacion = hab.observaciones || '';
        },
        error: () => {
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
      ? this.detallePeriodosDeuda.filter(dp => !dp.calculadoPorTasacion).map(dp => dp.periodo)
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
            const origen = await firstValueFrom(this.gestionPlanillasService.documentosPortal(declaracion.id));
            datosPdf = datosPdfPortal(origen);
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
      const blob = doc.output('blob');
      this.visorPlanillaBlobUrl = URL.createObjectURL(blob);
      this.visorPlanillaNombreArchivo = nombreArchivo;
      this.visorPlanillaPdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.visorPlanillaBlobUrl);
    } catch {
      this.errorVisorPlanilla = 'No se pudo generar la vista oficial de la planilla.';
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
    this.cargarConvenios();
    if (id) {
      const encontrado = this.conveniosRegistrados.find(c => c.cvp_id === id);
      if (encontrado) {
        this.verDetalleConvenio(encontrado);
      }
    }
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

  private generarQrPago30PngDataUrl(): string {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0) return '';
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
    const count = qr.getModuleCount();
    const cell = 6;
    const margin = 12;
    const size = count * cell + margin * 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
        }
      }
    }
    return canvas.toDataURL('image/png');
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
    if (!this.mesInicioCuotas || this.mesInicioCuotas < ymMinimo) {
      this.mesInicioCuotas = ymMinimo;
    }
    const [anioIni, mesIni] = this.mesInicioCuotas.split('-').map(Number);
    const primeraHabil = this.ajustarADiaHabilBolivia(anioIni, (mesIni || 1) - 1, this.diaBasePagoMensual);
    this.fechaPrimeraCuotaElegida = primeraHabil.fechaIso;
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
    this.sincronizarParametrosInicioCuotasDesdeReporte();
    this.recalcularCuotas(false);
  }

  alCambiarFechaPrimeraCuota(fechaStr: string, inputEl?: HTMLInputElement): void {
    this.fechaPrimeraCuotaElegida = fechaStr;
    if (!fechaStr || !/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) return;
    const [anio, mes, diaElegido] = fechaStr.split('-').map(Number);
    if (!anio || !mes || !diaElegido) return;

    if (diaElegido < 1 || diaElegido > 25) {
      this.diaBasePagoMensual = diaElegido;
      this.errorFechaCuotaRango = `⚠ No puede elegir el día ${diaElegido}. Solo se permite del 1 al 25 de cada mes (por febrero); elija otra fecha.`;
      this.cuotasSimuladas = [];
      return;
    }

    this.errorFechaCuotaRango = '';
    const diaBase = diaElegido;

    const baseStr = this.fechaReporte || new Date().toISOString().slice(0, 10);
    const dBase = new Date(`${baseStr}T12:00:00Z`);
    const sigMes = new Date(Date.UTC(dBase.getUTCFullYear(), dBase.getUTCMonth() + 1, 1, 12, 0, 0));
    const ymMinimo = sigMes.toISOString().slice(0, 7);
    const ymElegido = `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;

    this.mesInicioCuotas = ymElegido < ymMinimo ? ymMinimo : ymElegido;
    this.diaBasePagoMensual = diaBase;

    const [aFinal, mFinal] = this.mesInicioCuotas.split('-').map(Number);
    const ajustada = this.ajustarADiaHabilBolivia(aFinal, mFinal - 1, diaBase);
    this.fechaPrimeraCuotaElegida = ajustada.fechaIso;
    if (inputEl && inputEl.value !== ajustada.fechaIso) {
      inputEl.value = ajustada.fechaIso;
    }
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

    this.sincronizarParametrosInicioCuotasDesdeReporte();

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
    const esGuardado = !!convenio;
    const meta: Partial<MetadataAmortizacionDs25714> = esGuardado
      ? convenio!.metadataAmortizacion || {}
      : {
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
          subtotalDeuda: this.montoTotal,
          fechaDepositoInicial: this.fechaDepositoInicial,
          cuotaInicial: this.cuotaInicial,
          importeTotalFinanciar: this.saldoInsoluto,
          notaPeriodoDeuda: this.notaPeriodoDeuda,
          notaCargoNumero: this.notaCargoNumero,
          lugarFechaPie: this.lugarFechaPie
        };

    const empObj = esGuardado ? this.empresas.find(e => e.mpr_id === convenio!.cvp_empresa_id) : this.empresaSeleccionada;
    const empresaNombre = meta.empresaNombre || empObj?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = meta.nit || empObj?.mpr_nit || 'S/N';
    const patronal = meta.numeroPatronal || this.numeroPatronal || 'S/N';
    const fReporte = meta.fechaReporte || convenio?.cvp_fecha_suscripcion || this.fechaReporte;
    const fAnterior = meta.fechaAnteriorReporte || '';
    const ufv = Number(meta.ufvReporte || this.ufvReporte || 2.5407);
    const tasaAnual = Number(meta.tasaInteresAnual || 9.99);
    const nCuotas = esGuardado ? convenio!.cvp_numero_cuotas : this.numeroCuotas;

    const apDev = Number(meta.aportesDevengados ?? convenio?.cvp_monto_total ?? this.aportesDevengados);
    const act = Number(meta.actualizaciones ?? 0);
    const inter = Number(meta.intereses ?? 0);
    const mul = Number(meta.multas ?? 0);
    const gastos = Number(meta.gastosJudiciales ?? 0);
    const subtotal = Number((apDev + act + inter + mul + gastos).toFixed(2));
    const dep30 = Number(meta.cuotaInicial ?? convenio?.cvp_cuota_inicial ?? this.cuotaInicial);
    const fDep30 = meta.fechaDepositoInicial || fReporte;
    const impTotal = Number(Math.max(0, subtotal - dep30).toFixed(2));

    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    const fmtFecha = (iso?: string | null) => {
      if (!iso) return '';
      const p = String(iso).slice(0, 10).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    };

    const filas = esGuardado
      ? (convenio!.cuotas || []).map(c => ({
          nro: c.numeroCuota,
          fecha: fmtFecha(c.fechaVencimiento),
          capIni: c.saldoInicialCuota,
          interes: c.interesCuota,
          amortBs: c.capitalCuota,
          totalBs: c.totalCuota,
          ufvs: c.cuotaUfv || Number((c.totalCuota / ufv).toFixed(2))
        }))
      : this.cuotasSimuladas.map(c => ({
          nro: c.numero,
          fecha: fmtFecha(c.fechaPago),
          capIni: c.saldoInicial,
          interes: c.interes,
          amortBs: c.capital,
          totalBs: c.totalCuota,
          ufvs: c.cuotaUfv
        }));

    const sumInteres = filas.reduce((a, f) => a + f.interes, 0);
    const sumAmort = filas.reduce((a, f) => a + f.amortBs, 0);
    const sumTotalBs = filas.reduce((a, f) => a + f.totalBs, 0);
    const sumUfvs = filas.reduce((a, f) => a + f.ufvs, 0);

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>TABLA DE AMORTIZACIONES - ${empresaNombre}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111827; margin: 0; padding: 16px; }
    .titulo-principal { text-align: center; font-size: 15px; font-weight: 700; text-decoration: underline; margin-bottom: 2px; }
    .subtitulo { text-align: center; font-size: 11px; font-weight: 700; margin-bottom: 2px; }
    .expresado { text-align: center; font-size: 10px; font-weight: 700; margin-bottom: 14px; }
    .cabecera-grid { display: flex; justify-content: space-between; gap: 20px; margin-bottom: 14px; border: 1px solid #cbd5e1; padding: 10px 12px; border-radius: 4px; }
    .col-izq, .col-der { width: 48%; }
    .fila-dato { display: flex; justify-content: space-between; padding: 2px 0; }
    .fila-dato .lbl { font-weight: 700; color: #1e293b; }
    .fila-dato .val { text-align: right; }
    .fila-total-deuda { border-top: 1px solid #0f172a; border-bottom: 3px double #0f172a; font-weight: 700; margin-top: 4px; padding-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
    th, td { border: 1px solid #334155; padding: 5px 6px; }
    th { background: #e2e8f0; text-align: center; font-weight: 700; font-size: 9.5px; }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td.cen { text-align: center; }
    tr.totales td { font-weight: 700; background: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 3px double #0f172a; }
    .notas-pie { margin-top: 14px; font-size: 9.5px; line-height: 1.45; }
    .lugar-fecha { margin-top: 18px; text-align: right; font-weight: 700; font-size: 11px; }
  </style>
</head>
<body>
  <div class="titulo-principal">TABLA DE AMORTIZACIONES</div>
  <div class="subtitulo">(de conformidad a D.S. 25714 de 23/marzo/2000)</div>
  <div class="expresado">(EXPRESADO EN BOLIVIANOS)</div>

  <div class="cabecera-grid">
    <div class="col-izq">
      <div class="fila-dato"><span class="lbl">Empresa:</span><span class="val"><strong>${empresaNombre}</strong></span></div>
      <div class="fila-dato"><span class="lbl">Número de NIT:</span><span class="val">${nit}</span></div>
      <div class="fila-dato"><span class="lbl">Número patronal:</span><span class="val">${patronal}</span></div>
      <div class="fila-dato"><span class="lbl">Fecha de reporte:</span><span class="val">${fmtFecha(fReporte)}</span></div>
      ${fAnterior ? `<div class="fila-dato"><span class="lbl">Fecha anterior a la fecha de reporte:</span><span class="val">${fmtFecha(fAnterior)}</span></div>` : ''}
      <div class="fila-dato"><span class="lbl">UFV a la fecha de reporte:</span><span class="val"><strong>${fmt(ufv, 5)}</strong></span></div>
      <div class="fila-dato"><span class="lbl">Tasa de interés:</span><span class="val">${fmt(tasaAnual, 2)}</span></div>
      <div class="fila-dato"><span class="lbl">Número de cuotas:</span><span class="val"><strong>${nCuotas}</strong></span></div>
    </div>
    <div class="col-der">
      <div class="fila-dato"><span class="lbl">Aportes Devengados:</span><span class="val">${fmt(apDev)}</span></div>
      <div class="fila-dato"><span class="lbl">Actualizaciones:</span><span class="val">${fmt(act)}</span></div>
      <div class="fila-dato"><span class="lbl">Intereses:</span><span class="val">${fmt(inter)}</span></div>
      <div class="fila-dato"><span class="lbl">Multas:</span><span class="val">${fmt(mul)}</span></div>
      <div class="fila-dato"><span class="lbl">Gastos Judiciales:</span><span class="val">${fmt(gastos)} <small style="color:#475569;">(Subt: ${fmt(subtotal)})</small></span></div>
      <div class="fila-dato"><span class="lbl">menos: Depósito 30% de fecha ${fmtFecha(fDep30)}:</span><span class="val">-${fmt(dep30)}</span></div>
      <div class="fila-dato fila-total-deuda"><span class="lbl">IMPORTE TOTAL</span><span class="val">${fmt(impTotal)}</span></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>CUOTAS</th>
        <th>FECHA<br/>DE PAGO</th>
        <th>CAPITAL<br/>INICIAL</th>
        <th>INTERES<br/>0.01</th>
        <th>CUOTA AMORTIZ.<br/>MENSUAL Bs.</th>
        <th>TOTAL CUOTA<br/>MENSUAL Bs.</th>
        <th>CUOTA AMORTIZ.<br/>MENSUAL UFVs</th>
      </tr>
    </thead>
    <tbody>
      ${filas
        .map(
          f => `<tr>
        <td class="cen">${f.nro}</td>
        <td class="cen">${f.fecha}</td>
        <td class="num">${fmt(f.capIni)}</td>
        <td class="num">${fmt(f.interes)}</td>
        <td class="num">${fmt(f.amortBs)}</td>
        <td class="num"><strong>${fmt(f.totalBs)}</strong></td>
        <td class="num">${fmt(f.ufvs)}</td>
      </tr>`
        )
        .join('')}
      <tr class="totales">
        <td colspan="3" class="cen">T O T A L E S</td>
        <td class="num">${fmt(sumInteres)}</td>
        <td class="num">${fmt(sumAmort)}</td>
        <td class="num">${fmt(sumTotalBs)}</td>
        <td class="num">${fmt(sumUfvs)}</td>
      </tr>
    </tbody>
  </table>

  <div class="notas-pie">
    <div><strong>Nota:</strong> *Los importes correspondientes a las cuotas mensuales, al momento de pago deberán ser actualizadas a la variación de la UFV del día del depósito. (Ley 2434 de 21/12/2002)</div>
    ${meta.notaPeriodoDeuda ? `<div style="margin-top:4px;">*${meta.notaPeriodoDeuda} ${meta.notaCargoNumero ? '<strong>Nota de Cargo Nº ' + meta.notaCargoNumero + '</strong>' : ''}</div>` : ''}
  </div>

  <div class="lugar-fecha">La Paz, ${fmtFecha(fReporte)}</div>

  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=920,height=780');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      this.toast.advertencia('Habilite las ventanas emergentes para imprimir el PDF de la Tabla de Amortizaciones');
    }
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
      dp => Boolean(dp.calculadoPorTasacion || (dp.planillaPresentada && this.planillasFisicasVerificadas[dp.periodo]))
    );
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
      this.toast.exito(`Planilla de ${dp.periodo} cotejada con físico y marcada como CORRECTA.`);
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
    this.seleccionarEmpresaConvenio(emp);
    this.toast.exito(`Retomando trámite de ${emp.mpr_razon_social}. Registre el N° de Depósito en el Paso 3.2 y elija las cuotas en el Paso 4.`);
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

  imprimirFormularioPago30Pdf(): void {
    if (!this.empresaSeleccionada || this.cuotaInicial <= 0) return;
    const hoy = new Date().toISOString().slice(0, 10);
    this.fechaLimiteQr = this.fechaDepositoInicial || this.fechaReporte || hoy;
    if (!this.ordenPago30Generada) {
      this.ordenPago30Generada = true;
      this.guardarEstadoQrEmpresa();
    }
    this.pago30ConfirmadoBanco = true;
    if (!this.montoDepositadoInicial || this.montoDepositadoInicial <= 0) {
      this.montoDepositadoInicial = this.cuotaInicial;
    }
    const emp = this.empresaSeleccionada;
    const empleadorResponsable = (this.empleadorACargo || emp.mpr_representante_legal || '').trim() || emp.mpr_razon_social;
    const fmt = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const logoUrl = `${window.location.origin}/assets/icon/logo-cscra.png`;

    // 1. Generar y descargar PDF real con jsPDF (solo con Número de Cuenta Fiscal, sin QR)
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      doc.setDrawColor(15, 76, 129);
      doc.setLineWidth(0.7);
      doc.rect(12, 12, 192, 252);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 76, 129);
      doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', 18, 22);
      doc.setFontSize(9.5);
      doc.text('COTIZACIONES Y PLAN DE PAGOS (D.S. 25714)', 18, 27);
      doc.setFontSize(9);
      doc.rect(145, 16, 53, 10);
      doc.text('ORDEN DE DEPÓSITO 30%', 171.5, 22.5, { align: 'center' });
      doc.line(16, 32, 200, 32);

      doc.setTextColor(17, 24, 39);
      doc.setFontSize(13);
      doc.text('ORDEN DE DEPÓSITO BANCARIO INICIAL OBLIGATORIO (30%)', 108, 41, { align: 'center' });

      const filas: Array<[string, string]> = [
        ['Razón Social / Empresa:', emp.mpr_razon_social],
        ['Empleador / Rep. a Cargo:', empleadorResponsable],
        ['NIT / N° Patronal:', `${emp.mpr_nit} · Patronal: ${this.numeroPatronal || 'S/N'}`],
        ['Períodos en Mora Incluidos:', this.periodosEnMoraLista.join(', ') || 'Según liquidación'],
        ['Subtotal Deuda Liquidada:', `Bs ${fmt(this.montoTotal)}`],
        ['Entidad Bancaria Autorizada:', this.bancoDepositoInicial],
        ['N° de Cuenta Fiscal (Prueba):', `Cta. Fiscal Recaudadora N° ${this.numeroCuentaFiscalPrueba} (CSCyRA)`],
        ['Fecha Única de Depósito (UFV):', `${this.fechaLimiteQr || this.fechaDepositoInicial} (UFV ${Number(this.ufvReporte || 0).toFixed(5)})`],
        ['Saldo a Financiar (70%):', `Bs ${fmt(this.saldoInsoluto)}`]
      ];
      let y = 49;
      doc.setFontSize(9.5);
      for (const [k, v] of filas) {
        doc.setFillColor(239, 246, 255);
        doc.rect(18, y, 58, 8, 'FD');
        doc.setFillColor(255, 255, 255);
        doc.rect(76, y, 122, 8, 'D');
        doc.setFont('helvetica', 'bold');
        doc.text(k, 20, y + 5.5);
        doc.setFont('helvetica', 'normal');
        const valSplit = doc.splitTextToSize(String(v || ''), 118);
        doc.text(valSplit[0] || '', 78, y + 5.5);
        y += 8;
      }

      y += 6;
      // Caja monto exacto (izquierda) + Cuenta Bancaria destacada (derecha)
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(185, 28, 28);
      doc.setLineWidth(0.6);
      doc.rect(18, y, 92, 42, 'FD');
      doc.setTextColor(127, 29, 29);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('IMPORTE EXACTO A DEPOSITAR (30% INICIAL)', 64, y + 8, { align: 'center' });
      doc.setTextColor(185, 28, 28);
      doc.setFontSize(18);
      doc.text(`Bs ${fmt(this.cuotaInicial)}`, 64, y + 21, { align: 'center' });
      doc.setTextColor(17, 24, 39);
      doc.setFontSize(8);
      const literalLines = doc.splitTextToSize(`SON: ${this.montoALiteralBolivianos(this.cuotaInicial)}`, 86);
      doc.text(literalLines, 64, y + 31, { align: 'center' });

      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(15, 76, 129);
      doc.rect(114, y, 84, 42, 'FD');
      doc.setTextColor(15, 76, 129);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('CUENTA FISCAL RECAUDADORA AUTORIZADA', 156, y + 8, { align: 'center' });
      doc.setFontSize(11);
      doc.text(this.bancoDepositoInicial.toUpperCase(), 156, y + 17, { align: 'center' });
      doc.setFontSize(14);
      doc.text(`N° ${this.numeroCuentaFiscalPrueba}`, 156, y + 27, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text('Caja de Salud de Caminos y R.A.', 156, y + 35, { align: 'center' });

      y += 50;
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(217, 119, 6);
      doc.rect(18, y, 180, 24, 'FD');
      doc.setTextColor(120, 53, 15);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('CLÁUSULA DE RESPONSABILIDAD (D.S. 25714):', 21, y + 6);
      doc.setFont('helvetica', 'normal');
      const clausula = `El empleador debe depositar EXCLUSIVAMENTE el importe exacto de Bs ${fmt(this.cuotaInicial)} en la Cuenta Fiscal Recaudadora N° ${this.numeroCuentaFiscalPrueba} (${this.bancoDepositoInicial}) en la fecha indicada. En caso de efectuar un depósito por un monto mayor o distinto al autorizado, la Caja de Salud de Caminos y R.A. NO se hará responsable por pagos en demasía ni excedentes.`;
      doc.text(doc.splitTextToSize(clausula, 174), 21, y + 11.5);

      y += 48;
      doc.setDrawColor(51, 65, 85);
      doc.setTextColor(17, 24, 39);
      doc.line(28, y, 92, y);
      doc.line(124, y, 188, y);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Unidad de Cotizaciones CSCyRA', 60, y + 5, { align: 'center' });
      doc.text('Recibí Conforme (Empleador)', 156, y + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(empleadorResponsable, 156, y + 10, { align: 'center' });

      const nitLimpio = String(emp.mpr_nit || 'empresa').replace(/[^a-zA-Z0-9_-]/g, '');
      this.abrirJsPdfEnVisorModal(
        doc,
        `Orden de Depósito 30% Inicial · ${emp.mpr_razon_social}`,
        `Cuenta Fiscal N° ${this.numeroCuentaFiscalPrueba} (${this.bancoDepositoInicial}) · Bs ${fmt(this.cuotaInicial)}`,
        `Orden-Deposito-30-${nitLimpio}.pdf`
      );
      return;
    } catch {
      // Si falla jsPDF, continúa con vista HTML en modal
    }

    // 2. Vista en modal interno sin auto-impresión nativa (evita bloqueo del navegador embebido)
    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>ORDEN DE DEPÓSITO 30% INICIAL - ${emp.mpr_razon_social}</title>
  <style>
    @page { size: letter portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #111827; padding: 20px; background: #ffffff; }
    .hoja { max-width: 720px; margin: 0 auto; border: 2px solid #0f4c81; padding: 18px 22px; border-radius: 8px; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f4c81; padding-bottom: 10px; margin-bottom: 14px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 56px; }
    .head-titles { font-weight: 800; font-size: 12px; color: #0f4c81; line-height: 1.35; }
    .badge { border: 1.5px solid #0f4c81; padding: 6px 12px; font-weight: 800; font-size: 12px; }
    h2 { text-align: center; margin: 10px 0 14px 0; font-size: 15px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #334155; padding: 7px 10px; }
    th { background: #eff6ff; text-align: left; width: 34%; }
    .pago-qr-wrap { display: flex; gap: 14px; align-items: stretch; margin: 12px 0; }
    .monto-box { flex: 1; background: #fef2f2; border: 2px solid #b91c1c; padding: 14px; text-align: center; border-radius: 6px; display: flex; flex-direction: column; justify-content: center; }
    .monto-box .lbl { font-size: 11px; font-weight: 700; color: #7f1d1d; }
    .monto-box .val { font-size: 24px; font-weight: 800; color: #b91c1c; margin-top: 6px; }
    .cuenta-box { flex: 1; background: #eff6ff; border: 2px solid #0f4c81; padding: 14px; text-align: center; border-radius: 6px; display: flex; flex-direction: column; justify-content: center; }
    .cuenta-box .c-lbl { font-size: 11px; font-weight: 700; color: #0f4c81; }
    .cuenta-box .c-banco { font-size: 13px; font-weight: 800; color: #1e293b; margin-top: 5px; }
    .cuenta-box .c-num { font-size: 20px; font-weight: 800; color: #0f4c81; margin-top: 4px; letter-spacing: 0.5px; }
    .aviso-legal { background: #fffbeb; border: 1.5px solid #d97706; padding: 10px 14px; font-size: 11px; line-height: 1.45; border-radius: 6px; }
    .firmas { display: flex; justify-content: space-around; margin-top: 44px; text-align: center; }
    .firma { border-top: 1px solid #334155; width: 220px; padding-top: 5px; font-size: 10.5px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="head">
      <div class="head-left">
        <img src="${logoUrl}" alt="CSC" />
        <div class="head-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES Y PLAN DE PAGOS (D.S. 25714)
        </div>
      </div>
      <div class="badge">ORDEN DE DEPÓSITO 30%</div>
    </div>
    <h2>Orden de Depósito Bancario Inicial Obligatorio (30%)</h2>
    <table>
      <tr><th>Razón Social / Empresa:</th><td><strong>${emp.mpr_razon_social}</strong></td></tr>
      <tr><th>Empleador / Rep. a Cargo:</th><td><strong>${empleadorResponsable}</strong></td></tr>
      <tr><th>NIT / N° Patronal:</th><td>${emp.mpr_nit} · Patronal: ${this.numeroPatronal || 'S/N'}</td></tr>
      <tr><th>Períodos en Mora Incluidos:</th><td>${this.periodosEnMoraLista.join(', ') || 'Según liquidación'}</td></tr>
      <tr><th>Subtotal Deuda Liquidada:</th><td>Bs ${fmt(this.montoTotal)}</td></tr>
      <tr><th>Entidad Bancaria Autorizada:</th><td>${this.bancoDepositoInicial}</td></tr>
      <tr><th>N° de Cuenta Fiscal Recaudadora:</th><td><strong>${this.numeroCuentaFiscalPrueba}</strong> (Caja de Salud de Caminos y R.A.)</td></tr>
      <tr><th>Fecha Única de Depósito (UFV):</th><td>${this.fechaLimiteQr || this.fechaDepositoInicial} (UFV ${Number(this.ufvReporte || 0).toFixed(5)})</td></tr>
      <tr><th>Saldo Restante a Financiar (70%):</th><td>Bs ${fmt(this.saldoInsoluto)}</td></tr>
    </table>
    <div class="pago-qr-wrap">
      <div class="monto-box">
        <div class="lbl">IMPORTE EXACTO A DEPOSITAR (30% INICIAL)</div>
        <div class="val">Bs ${fmt(this.cuotaInicial)}</div>
        <div style="font-size:11px; font-weight:700; margin-top:6px;">SON: ${this.montoALiteralBolivianos(this.cuotaInicial)}</div>
      </div>
      <div class="cuenta-box">
        <div class="c-lbl">CUENTA FISCAL RECAUDADORA AUTORIZADA</div>
        <div class="c-banco">${this.bancoDepositoInicial.toUpperCase()}</div>
        <div class="c-num">N° ${this.numeroCuentaFiscalPrueba}</div>
        <div style="font-size:10.5px; color:#334155; margin-top:4px;">Caja de Salud de Caminos y R.A.</div>
      </div>
    </div>
    <div class="aviso-legal">
      <strong>CLÁUSULA DE RESPONSABILIDAD (D.S. 25714):</strong> El empleador debe depositar <strong>EXCLUSIVAMENTE</strong> el importe exacto de <strong>Bs ${fmt(this.cuotaInicial)}</strong> en la Cuenta Fiscal Recaudadora N° <strong>${this.numeroCuentaFiscalPrueba}</strong> (${this.bancoDepositoInicial}) en la fecha liquidada. En caso de efectuar un depósito por un monto mayor o distinto al autorizado en la presente orden, la <strong>Caja de Salud de Caminos y R.A. NO se hará responsable por pagos en demasía ni excedentes</strong>.
    </div>
    <div class="firmas">
      <div class="firma">Unidad de Cotizaciones CSCyRA</div>
      <div class="firma">
        Recibí Conforme (Empleador)<br />
        <span style="font-weight:400;">${empleadorResponsable}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
    this.abrirVentanaImpresion(html);
  }

  private abrirJsPdfEnVisorModal(
    doc: jsPDF,
    titulo: string,
    subtitulo: string,
    nombreArchivo: string
  ): void {
    this.cerrarVisorDocConvenio();
    const blob = doc.output('blob');
    const rawUrl = window.URL.createObjectURL(blob);
    this.visorDocConvenio = {
      titulo,
      subtitulo,
      url: this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl),
      rawUrl,
      blob,
      nombreArchivo,
      esPdf: true
    };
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

  imprimirOrdenDepositoCuotaPdf(): void {
    if (!this.cuotaEnPago || !this.convenioSeleccionado) return;
    if (!this.pagoUfvDisponible || this.pagoUfvDiaDeposito <= 0) {
      this.toast.advertencia(this.errorPagoUfv || 'Seleccione una fecha con UFV oficial publicada por el BCB.');
      return;
    }
    const conv = this.convenioSeleccionado;
    const cuota = this.cuotaEnPago;
    const emp = this.empresas.find(e => e.mpr_id === conv.cvp_empresa_id);
    const razon = conv.metadataAmortizacion?.empresaNombre || emp?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = conv.metadataAmortizacion?.nit || emp?.mpr_nit || 'S/N';
    const patronal = conv.metadataAmortizacion?.numeroPatronal || 'S/N';
    const empleadorResp = emp?.mpr_representante_legal || razon;
    const ufvBase = cuota.ufvBase || conv.metadataAmortizacion?.ufvReporte || 0;
    const cuotaUfv = cuota.cuotaUfv || (ufvBase > 0 ? Number((Number(cuota.totalCuota) / ufvBase).toFixed(2)) : 0);
    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    doc.setDrawColor(15, 76, 129);
    doc.setLineWidth(0.7);
    doc.rect(12, 12, 192, 252);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 76, 129);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', 18, 22);
    doc.setFontSize(9.5);
    doc.text('UNIDAD DE COTIZACIONES · PLAN DE PAGOS (D.S. 25714 / LEY 2434)', 18, 27);
    doc.setFontSize(9);
    doc.rect(140, 16, 58, 10);
    doc.text(`ORDEN CUOTA #${cuota.numeroCuota} DE ${conv.cvp_numero_cuotas}`, 169, 22.5, { align: 'center' });
    doc.line(16, 32, 200, 32);

    doc.setTextColor(17, 24, 39);
    doc.setFontSize(12.5);
    doc.text(`ORDEN DE DEPÓSITO BANCARIO — CUOTA #${cuota.numeroCuota} ACTUALIZADA EN UFV`, 108, 41, { align: 'center' });

    const filas: Array<[string, string]> = [
      ['N° de Convenio:', conv.cvp_numero_convenio],
      ['Razón Social / Empresa:', razon],
      ['NIT / N° Patronal:', `${nit} · Patronal: ${patronal}`],
      ['Cuota a Cancelar:', `Cuota #${cuota.numeroCuota} de ${conv.cvp_numero_cuotas} (Vencimiento programado: ${cuota.fechaVencimiento.slice(0, 10)})`],
      ['Cuota Fija en UFVs:', `${fmt(cuotaUfv)} UFVs (Cuota Base Inicial: Bs ${fmt(cuota.totalCuota)})`],
      ['Fecha Única de Depósito:', `${this.pagoFecha} · UFV Oficial BCB del día: ${fmt(this.pagoUfvDiaDeposito, 5)}`],
      ['Variación Ley 2434 (UFV):', `${this.pagoDiferenciaUfvBs >= 0 ? '+' : ''}Bs ${fmt(this.pagoDiferenciaUfvBs)}`],
      ['Entidad Bancaria:', 'Banco Unión S.A.'],
      ['N° de Cuenta Fiscal:', `Cta. Fiscal Recaudadora N° ${this.numeroCuentaFiscalPrueba} (CSCyRA)`]
    ];

    let y = 48;
    doc.setFontSize(9.2);
    for (const [k, v] of filas) {
      doc.setFillColor(239, 246, 255);
      doc.rect(18, y, 56, 8, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(74, y, 124, 8, 'D');
      doc.setFont('helvetica', 'bold');
      doc.text(k, 20, y + 5.4);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(String(v || ''), 120)[0] || '', 76, y + 5.4);
      y += 8;
    }

    y += 6;
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(185, 28, 28);
    doc.setLineWidth(0.6);
    doc.rect(18, y, 92, 42, 'FD');
    doc.setTextColor(127, 29, 29);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(`MONTO EXACTO A DEPOSITAR — CUOTA #${cuota.numeroCuota}`, 64, y + 8, { align: 'center' });
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(18);
    doc.text(`Bs ${fmt(this.pagoCuotaActualizadaBs)}`, 64, y + 21, { align: 'center' });
    doc.setTextColor(17, 24, 39);
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(`SON: ${this.montoALiteralBolivianos(this.pagoCuotaActualizadaBs)}`, 86), 64, y + 31, { align: 'center' });

    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(15, 76, 129);
    doc.rect(114, y, 84, 42, 'FD');
    doc.setTextColor(15, 76, 129);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('CUENTA FISCAL RECAUDADORA AUTORIZADA', 156, y + 8, { align: 'center' });
    doc.setFontSize(11);
    doc.text('BANCO UNIÓN S.A.', 156, y + 17, { align: 'center' });
    doc.setFontSize(14);
    doc.text(`N° ${this.numeroCuentaFiscalPrueba}`, 156, y + 27, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('Caja de Salud de Caminos y R.A.', 156, y + 35, { align: 'center' });

    y += 50;
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    doc.rect(18, y, 180, 24, 'FD');
    doc.setTextColor(120, 53, 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('INSTRUCCIONES DE PAGO (LEY 2434 / D.S. 25714):', 21, y + 6);
    doc.setFont('helvetica', 'normal');
    const inst = `El importe de Bs ${fmt(this.pagoCuotaActualizadaBs)} está calculado con la UFV del día ${this.pagoFecha} (${fmt(this.pagoUfvDiaDeposito, 5)}) y es válido ÚNICAMENTE para esa fecha. Realice el depósito exacto en la Cuenta Fiscal N° ${this.numeroCuentaFiscalPrueba} (Banco Unión S.A.) y presente la boleta bancaria física al funcionario de Ventanilla de Cotizaciones CSCyRA.`;
    doc.text(doc.splitTextToSize(inst, 174), 21, y + 11.5);

    y += 46;
    doc.setDrawColor(51, 65, 85);
    doc.setTextColor(17, 24, 39);
    doc.line(28, y, 92, y);
    doc.line(124, y, 188, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Unidad de Cotizaciones CSCyRA', 60, y + 5, { align: 'center' });
    doc.text('Recibí Orden de Depósito (Empleador)', 156, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(empleadorResp, 156, y + 10, { align: 'center' });

    const nitLimpio = String(nit).replace(/[^a-zA-Z0-9_-]/g, '');
    this.abrirJsPdfEnVisorModal(
      doc,
      `Orden de Depósito — Cuota #${cuota.numeroCuota} (${conv.cvp_numero_convenio})`,
      `${razon} · Monto exacto UFV del ${this.pagoFecha}: Bs ${fmt(this.pagoCuotaActualizadaBs)}`,
      `Orden-Cuota-${cuota.numeroCuota}-${nitLimpio}.pdf`
    );
  }

  imprimirReciboCuotaPdf(cuota: CuotaConvenio): void {
    if (!this.convenioSeleccionado) return;
    const conv = this.convenioSeleccionado;
    const emp = this.empresas.find(e => e.mpr_id === conv.cvp_empresa_id);
    const razon = conv.metadataAmortizacion?.empresaNombre || emp?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = conv.metadataAmortizacion?.nit || emp?.mpr_nit || 'S/N';
    const patronal = conv.metadataAmortizacion?.numeroPatronal || 'S/N';
    const ufvBase = cuota.ufvBase || conv.metadataAmortizacion?.ufvReporte || 0;
    const ufvDep = cuota.ufvDiaDeposito || ufvBase;
    const montoPagado = Number(cuota.montoPagado || cuota.cuotaActualizadaBs || cuota.totalCuota);
    const difUfv = Number(cuota.diferenciaUfvBs ?? (montoPagado - Number(cuota.totalCuota)));

    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    doc.setDrawColor(15, 76, 129);
    doc.setLineWidth(0.7);
    doc.rect(12, 12, 192, 252);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 76, 129);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', 18, 22);
    doc.setFontSize(9.5);
    doc.text('UNIDAD DE COTIZACIONES — RECIBO OFICIAL DE AMORTIZACIÓN', 18, 27);
    doc.setFillColor(220, 252, 231);
    doc.setDrawColor(22, 101, 52);
    doc.rect(144, 16, 54, 10, 'FD');
    doc.setTextColor(22, 101, 52);
    doc.setFontSize(8.8);
    doc.text(`CUOTA #${cuota.numeroCuota} PAGADA`, 171, 22.5, { align: 'center' });
    doc.setDrawColor(15, 76, 129);
    doc.line(16, 32, 200, 32);

    doc.setTextColor(17, 24, 39);
    doc.setFontSize(12);
    doc.text('COMPROBANTE OFICIAL DE PAGO Y AMORTIZACIÓN DE CUOTA (D.S. 25714 / LEY 2434)', 108, 41, { align: 'center' });

    const filasCabecera: Array<[string, string]> = [
      ['N° de Convenio:', `${conv.cvp_numero_convenio} (Cuota #${cuota.numeroCuota} de ${conv.cvp_numero_cuotas})`],
      ['Razón Social / Empresa:', razon],
      ['NIT / N° Patronal CSC:', `${nit} · Patronal: ${patronal}`],
      ['Fecha de Depósito:', String(cuota.fechaPago || '').slice(0, 10)],
      ['UFV Base / UFV Depósito:', `UFV Base: ${fmt(ufvBase, 5)} · UFV Día Depósito: ${fmt(ufvDep, 5)}`],
      ['Respaldo Bancario:', String(cuota.observaciones || 'Verificado en Ventanilla CSCyRA')]
    ];

    let y = 49;
    doc.setFontSize(9.2);
    for (const [k, v] of filasCabecera) {
      doc.setFillColor(241, 245, 249);
      doc.rect(18, y, 52, 8.5, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(70, y, 128, 8.5, 'D');
      doc.setFont('helvetica', 'bold');
      doc.text(k, 20, y + 5.7);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(String(v || ''), 124)[0] || '', 72, y + 5.7);
      y += 8.5;
    }

    y += 8;
    doc.setFillColor(15, 76, 129);
    doc.setTextColor(255, 255, 255);
    doc.rect(18, y, 132, 9, 'F');
    doc.rect(150, y, 48, 9, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('CONCEPTO DE AMORTIZACIÓN', 21, y + 6);
    doc.text('IMPORTE (Bs)', 195, y + 6, { align: 'right' });
    y += 9;

    const conceptos: Array<[string, string]> = [
      [`Capital Inicial de la Cuota #${cuota.numeroCuota}`, `Bs ${fmt(cuota.saldoInicialCuota)}`],
      ['Amortización de Capital Mensual', `Bs ${fmt(cuota.capitalCuota)}`],
      ['Interés de Convenio Mensual (1% — D.S. 25714)', `Bs ${fmt(cuota.interesCuota)}`],
      [`Total Cuota Mensual Base (${fmt(cuota.cuotaUfv || 0)} UFVs)`, `Bs ${fmt(cuota.totalCuota)}`],
      ['Actualización por Variación UFV al Día de Depósito (Ley 2434)', `${difUfv >= 0 ? '+' : ''}Bs ${fmt(difUfv)}`]
    ];

    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'normal');
    for (const [cNombre, cValor] of conceptos) {
      doc.rect(18, y, 132, 8.5, 'D');
      doc.rect(150, y, 48, 8.5, 'D');
      doc.text(cNombre, 21, y + 5.7);
      doc.setFont('helvetica', 'bold');
      doc.text(cValor, 195, y + 5.7, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 8.5;
    }

    doc.setFillColor(220, 252, 231);
    doc.setDrawColor(22, 101, 52);
    doc.rect(18, y, 132, 11, 'FD');
    doc.rect(150, y, 48, 11, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(22, 101, 52);
    doc.text('TOTAL DEPOSITADO Y VERIFICADO EN BOLETA BANCARIA', 21, y + 7.2);
    doc.setFontSize(11);
    doc.text(`Bs ${fmt(montoPagado)}`, 195, y + 7.2, { align: 'right' });

    y += 16;
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(8.5);
    doc.text(`SON: ${this.montoALiteralBolivianos(montoPagado)}`, 18, y);

    y += 42;
    doc.setDrawColor(51, 65, 85);
    doc.setTextColor(17, 24, 39);
    doc.line(28, y, 92, y);
    doc.line(124, y, 188, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Firma y Sello Empleador / Depositante', 60, y + 5, { align: 'center' });
    doc.text('Sello Oficial Ventanilla Cotizaciones CSCyRA', 156, y + 5, { align: 'center' });

    const nitLimpio = String(nit).replace(/[^a-zA-Z0-9_-]/g, '');
    this.abrirJsPdfEnVisorModal(
      doc,
      `Recibo Oficial — Cuota #${cuota.numeroCuota} (${conv.cvp_numero_convenio})`,
      `${razon} · Monto Verificado: Bs ${fmt(montoPagado)} · PAGADA`,
      `Recibo-Cuota-${cuota.numeroCuota}-${nitLimpio}.pdf`
    );
  }

  private montoALiteralBolivianos(monto: number): string {
    const valor = Math.max(0, Number(monto || 0));
    const entero = Math.floor(valor);
    const centavos = Math.round((valor - entero) * 100);
    const centavosStr = String(centavos).padStart(2, '0');

    const unidades = [
      '', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE',
      'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
      'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'
    ];
    const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    const convertirMenor1000 = (n: number): string => {
      if (n === 0) return '';
      if (n === 100) return 'CIEN';
      const c = Math.floor(n / 100);
      const r = n % 100;
      const parteC = centenas[c];
      let parteR = '';
      if (r < 30) {
        parteR = unidades[r];
      } else {
        const d = Math.floor(r / 10);
        const u = r % 10;
        parteR = u > 0 ? `${decenas[d]} Y ${unidades[u]}` : decenas[d];
      }
      return [parteC, parteR].filter(Boolean).join(' ');
    };

    const convertir = (n: number): string => {
      if (n === 0) return 'CERO';
      const millones = Math.floor(n / 1_000_000);
      const miles = Math.floor((n % 1_000_000) / 1000);
      const resto = n % 1000;
      const partes: string[] = [];
      if (millones > 0) {
        partes.push(millones === 1 ? 'UN MILLÓN' : `${convertirMenor1000(millones)} MILLONES`);
      }
      if (miles > 0) {
        partes.push(miles === 1 ? 'MIL' : `${convertirMenor1000(miles)} MIL`);
      }
      if (resto > 0) {
        partes.push(convertirMenor1000(resto));
      }
      return partes.join(' ');
    };

    return `${convertir(entero)} ${centavosStr}/100 BOLIVIANOS`;
  }

  private formatearFechaCorta(fechaIso?: string | null): string {
    if (!fechaIso) return '___/___/______';
    const d = new Date(fechaIso);
    if (isNaN(d.getTime())) return String(fechaIso);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  private formatearFechaLargaEmision(fechaIso?: string | null): string {
    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    const d = fechaIso ? new Date(fechaIso) : new Date();
    if (isNaN(d.getTime())) return `La Paz, ${fechaIso}`;
    return `La Paz, ${d.getUTCDate()} de ${meses[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
  }

  private extraerRangoPeriodos(periodosLista?: string[], textoAlterno?: string): string {
    if (periodosLista && periodosLista.length > 0) {
      if (periodosLista.length === 1) return periodosLista[0].toUpperCase();
      return `${periodosLista[0].toUpperCase()} a ${periodosLista[periodosLista.length - 1].toUpperCase()}`;
    }
    if (textoAlterno && textoAlterno.trim()) {
      const partes = textoAlterno.split(',').map(s => s.trim()).filter(Boolean);
      if (partes.length > 1) return `${partes[0].toUpperCase()} a ${partes[partes.length - 1].toUpperCase()}`;
      return textoAlterno.trim().toUpperCase();
    }
    return 'MES/AÑO a MES/AÑO';
  }

  imprimirNotaAvisoPdf(aviso: NotaAvisoCoactiva): void {
    const fechaRef = (aviso.fechaEmision || new Date().toISOString()).slice(0, 10);
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(aviso.empresaId, fechaRef).subscribe({
      next: desglose => this.renderizarNotaAvisoOficialPdf(aviso, desglose),
      error: () => this.renderizarNotaAvisoOficialPdf(aviso, null)
    });
  }

  private renderizarNotaAvisoOficialPdf(
    aviso: NotaAvisoCoactiva,
    desglose: {
      numeroPatronal?: string;
      aportesDevengados?: number;
      actualizaciones?: number;
      intereses?: number;
      multas?: number;
      periodosEnMoraLista?: string[];
    } | null
  ): void {
    const emp = this.empresas.find(e => e.mpr_id === aviso.empresaId);
    const razon = (emp?.mpr_razon_social || `EMPRESA #${aviso.empresaId}`).toUpperCase();
    const representante = (emp?.mpr_representante_legal || 'REPRESENTANTE LEGAL REGISTRADO').toUpperCase();
    const domicilio = (emp?.mpr_direccion || 'NO REGISTRADO').toUpperCase();
    const telefono = emp?.mpr_telefono || 'S/N';
    const nit = emp?.mpr_nit || 'S/N';
    const patronal = desglose?.numeroPatronal || 'S/N';
    const rangoPeriodos = this.extraerRangoPeriodos(desglose?.periodosEnMoraLista, aviso.periodosDeudores || undefined);

    const montoTotal = Number(aviso.montoNotificado || 0);
    let aportePatronal = Number(desglose?.aportesDevengados || 0);
    let actualizaciones = Number(desglose?.actualizaciones || 0);
    let intereses = Number(desglose?.intereses || 0);
    let multasTotal = Number(desglose?.multas || 0);
    const sumaDesglose = aportePatronal + actualizaciones + intereses + multasTotal;

    if (sumaDesglose <= 0 && montoTotal > 0) {
      aportePatronal = Number((montoTotal * 0.82).toFixed(2));
      actualizaciones = Number((montoTotal * 0.04).toFixed(2));
      intereses = Number((montoTotal * 0.11).toFixed(2));
      multasTotal = Number((montoTotal - (aportePatronal + actualizaciones + intereses)).toFixed(2));
    }

    const multa10Intereses = Number(Math.min(multasTotal, Number((intereses * 0.1).toFixed(2))).toFixed(2));
    const multa1NoPres = Number(Math.max(0, multasTotal - multa10Intereses).toFixed(2));
    const totalFinal = montoTotal > 0 ? montoTotal : Number((aportePatronal + actualizaciones + intereses + multa10Intereses + multa1NoPres).toFixed(2));

    const fmt = (n: number) =>
      n > 0 ? Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-';
    const fmtTotal = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const logoUrl = `${window.location.origin}/assets/icon/logo-cscra.png`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>NOTA DE AVISO Nº ${aviso.numeroNota}</title>
  <style>
    @page { size: letter portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 20px; }
    .hoja { max-width: 760px; margin: 0 auto; background: #fff; }
    .top-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 6px; }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .brand-left img { width: 64px; height: auto; object-fit: contain; }
    .brand-titles { font-weight: 700; font-size: 11.5px; line-height: 1.35; text-transform: uppercase; }
    .correlativo-box { border: 1.5px solid #000; padding: 5px 14px; font-weight: 700; font-size: 12px; margin-top: 22px; min-width: 190px; text-align: center; }
    .titulo-banner { border: 1.5px solid #000; text-align: center; font-size: 16px; font-weight: 800; letter-spacing: 0.6px; padding: 4px 0; margin: 8px 0 10px 0; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.grid th, table.grid td { border: 1.5px solid #000; padding: 5px 8px; vertical-align: middle; }
    .lbl { font-weight: 700; text-align: right; width: 24%; white-space: nowrap; font-size: 10.5px; }
    .val { font-weight: 600; font-size: 11px; }
    .concepto-row { display: flex; align-items: center; gap: 10px; margin: 8px 0 10px 0; }
    .concepto-lbl { font-weight: 700; white-space: nowrap; font-size: 11px; }
    .concepto-box { flex: 1; border: 1.5px solid #000; padding: 4px 10px; font-style: italic; font-weight: 600; text-align: center; font-size: 10.5px; letter-spacing: 0.3px; }
    table.liq { width: 100%; border-collapse: collapse; }
    table.liq th, table.liq td { border: 1.5px solid #000; padding: 5px 8px; }
    table.liq thead th { text-align: center; font-weight: 800; font-size: 11px; background: #fff; }
    .texto-legal-cell { font-size: 10.5px; line-height: 1.45; text-align: justify; vertical-align: top; padding: 8px 10px !important; }
    .detalle-row td { border-top: none !important; border-bottom: none !important; padding: 3px 8px !important; font-size: 10.5px; }
    .detalle-row td.lbl-det { text-align: right; font-weight: 700; }
    .detalle-row td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row td { font-weight: 800; font-size: 11.5px; border-top: 1.5px solid #000 !important; }
    .total-row td.num { text-align: right; }
    .literal-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .literal-table td { border: 1.5px solid #000; padding: 6px 8px; font-size: 10.5px; }
    .obs-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .obs-table td { border: 1.5px solid #000; padding: 7px 10px; font-size: 10.5px; line-height: 1.4; }
    .firmas-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .firmas-table td { border: 1.5px solid #000; width: 33.33%; text-align: center; vertical-align: bottom; padding: 6px; }
    .firma-espacio { height: 54px; }
    .firma-cargo { border-top: 1.5px solid #000; font-size: 9.5px; font-weight: 700; padding-top: 5px; line-height: 1.3; }
    .pie-fecha { text-align: center; font-weight: 700; font-size: 11px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="top-header">
      <div class="brand-left">
        <img src="${logoUrl}" alt="Caja de Salud de Caminos" />
        <div class="brand-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES<br />
          ADMINISTRACIÓN REGIONAL: LA PAZ
        </div>
      </div>
      <div class="correlativo-box">Nº ${aviso.numeroNota}</div>
    </div>

    <div class="titulo-banner">NOTA DE AVISO</div>

    <table class="grid">
      <tr>
        <td class="lbl">GIRADO CONTRA:</td>
        <td class="val" colspan="3">${razon}</td>
      </tr>
      <tr>
        <td class="lbl">REPRESENTANTE LEGAL:</td>
        <td class="val" colspan="3">${representante}</td>
      </tr>
      <tr>
        <td class="lbl">DOMICILIO LEGAL:</td>
        <td class="val" colspan="3">${domicilio}</td>
      </tr>
      <tr>
        <td class="lbl">N° TELEFONO:</td>
        <td class="val" colspan="3">${telefono}</td>
      </tr>
      <tr>
        <td class="lbl">N.I.T.:</td>
        <td class="val" style="width: 26%;">${nit}</td>
        <td class="lbl" style="width: 22%;">N° PATRONAL:</td>
        <td class="val" style="width: 28%;">${patronal}</td>
      </tr>
    </table>

    <div class="concepto-row">
      <div class="concepto-lbl">Por el siguiente concepto:</div>
      <div class="concepto-box">APORTES DEVENGADOS, ACTUALIZACIONES, INTERESES Y MULTAS</div>
    </div>

    <table class="liq">
      <thead>
        <tr>
          <th style="width: 52%;">DETALLE - CONCEPTO</th>
          <th style="width: 24%;">PARCIALES</th>
          <th style="width: 24%;">TOTALES</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="texto-legal-cell" style="border-bottom: none;">
            Liquidación de aportes devengados, actualizaciones, intereses y multas, por concepto de salarios mensuales cancelados en favor del trabajador, por el período comprendido entre
            <strong><u>${rangoPeriodos}</u></strong>, en cumplimiento a la Ley N° 10173 de 28 de marzo de 1972, en su Artículo 32, Decreto Supremo N° 25714 de 23 de marzo de 2000 y Ley 2434 de 21 de diciembre de 2002, respectivamente.
          </td>
          <td style="border-bottom: none;"></td>
          <td style="border-bottom: none;"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Aporte Patronal 10% S/Planillas</td>
          <td class="num">${fmt(aportePatronal)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Actualizaciones</td>
          <td class="num">${fmt(actualizaciones)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Intereses S/Aportes Devengados S/Anexo</td>
          <td class="num">${fmt(intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Multas 10% S/Intereses</td>
          <td class="num">${fmt(multa10Intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det" style="padding-bottom: 8px !important;">Multas 1% p/No presentación planillas</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmt(multa1NoPres)}</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmtTotal(totalFinal)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2" style="text-align: right;">TOTAL Bs</td>
          <td class="num">${fmtTotal(totalFinal)}</td>
        </tr>
      </tbody>
    </table>

    <table class="literal-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">LA SUMA DE:</td>
        <td style="font-weight: 700;">${this.montoALiteralBolivianos(totalFinal)}</td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">OBSERVACIONES:</td>
        <td style="text-align: center;">
          La presente Nota de Aviso, debe ser cancelada en el plazo de <strong>tres (3) días hábiles</strong> a partir de la fecha de recepción indefectiblemente, caso contrario se procederá a girar la Nota de Cargo, con los recargos de Ley y proceder a su cobro por la vía coactiva social.
        </td>
      </tr>
    </table>

    <table class="firmas-table">
      <tr>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">RESPONSABLE DE COTIZACIONES<br />REGIONAL</div>
        </td>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">DIRECTOR NACIONAL DE PLANIFICACIÓN O ADMINISTRADOR REGIONAL</div>
        </td>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">DIRECTOR GENERAL EJECUTIVO<br />O JEFE MÉDICO REGIONAL</div>
        </td>
      </tr>
    </table>

    <div class="pie-fecha">LUGAR Y FECHA DE EMISIÓN: ${this.formatearFechaLargaEmision(aviso.fechaEmision)}</div>
  </div>
</body>
</html>`;
    this.abrirVentanaImpresion(html);
  }

  imprimirNotaCargoPdf(cargo: NotaCargoCoactiva): void {
    const fechaRef = (cargo.fechaEmision || new Date().toISOString()).slice(0, 10);
    this.cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(cargo.empresaId, fechaRef).subscribe({
      next: desglose => this.renderizarNotaCargoOficialPdf(cargo, desglose),
      error: () => this.renderizarNotaCargoOficialPdf(cargo, null)
    });
  }

  private renderizarNotaCargoOficialPdf(
    cargo: NotaCargoCoactiva,
    desglose: {
      numeroPatronal?: string;
      aportesDevengados?: number;
      actualizaciones?: number;
      intereses?: number;
      multas?: number;
      periodosEnMoraLista?: string[];
    } | null
  ): void {
    const emp = this.empresas.find(e => e.mpr_id === cargo.empresaId);
    const razon = (emp?.mpr_razon_social || `EMPRESA #${cargo.empresaId}`).toUpperCase();
    const representante = (emp?.mpr_representante_legal || 'REPRESENTANTE LEGAL REGISTRADO').toUpperCase();
    const domicilio = (emp?.mpr_direccion || 'NO REGISTRADO').toUpperCase();
    const telefono = emp?.mpr_telefono || 'S/N';
    const nit = emp?.mpr_nit || 'S/N';
    const patronal = desglose?.numeroPatronal || 'S/N';
    const rangoPeriodos = this.extraerRangoPeriodos(desglose?.periodosEnMoraLista, cargo.observaciones || '');

    const montoBase = Number(cargo.montoBase || 0);
    const gastosJudiciales = Number(cargo.recargo3Pct || Number((montoBase * 0.03).toFixed(2)));
    const totalNotaCargo = Number(cargo.totalConRecargo || Number((montoBase + gastosJudiciales).toFixed(2)));

    let aportePatronal = Number(desglose?.aportesDevengados || 0);
    let actualizaciones = Number(desglose?.actualizaciones || 0);
    let intereses = Number(desglose?.intereses || 0);
    let multasTotal = Number(desglose?.multas || 0);
    const sumaDesglose = aportePatronal + actualizaciones + intereses + multasTotal;

    if (sumaDesglose <= 0 && montoBase > 0) {
      aportePatronal = Number((montoBase * 0.82).toFixed(2));
      actualizaciones = Number((montoBase * 0.04).toFixed(2));
      intereses = Number((montoBase * 0.11).toFixed(2));
      multasTotal = Number((montoBase - (aportePatronal + actualizaciones + intereses)).toFixed(2));
    }

    const multa10Intereses = Number(Math.min(multasTotal, Number((intereses * 0.1).toFixed(2))).toFixed(2));
    const multa1NoPres = Number(Math.max(0, multasTotal - multa10Intereses).toFixed(2));

    const avisoVinculado = this.notasAviso.find(a => a.id === cargo.notaAvisoId || a.empresaId === cargo.empresaId);
    const obsTexto = avisoVinculado
      ? `Conforme a la NOTA DE AVISO Nº ${avisoVinculado.numeroNota} de fecha ${this.formatearFechaCorta(avisoVinculado.fechaEmision)} y notificado en fecha ${this.formatearFechaCorta(avisoVinculado.archivoFirmadoFecha || avisoVinculado.fechaEmision)}.`
      : cargo.observaciones || `Conforme a la NOTA DE AVISO previa y liquidación oficial de aportes devengados.`;

    const fmt = (n: number) =>
      n > 0 ? Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-';
    const fmtTotal = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const logoUrl = `${window.location.origin}/assets/icon/logo-cscra.png`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>NOTA DE CARGO Nº ${cargo.numeroNota}</title>
  <style>
    @page { size: letter portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 20px; }
    .hoja { max-width: 760px; margin: 0 auto; background: #fff; }
    .top-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 6px; }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .brand-left img { width: 64px; height: auto; object-fit: contain; }
    .brand-titles { font-weight: 700; font-size: 11.5px; line-height: 1.35; text-transform: uppercase; }
    .correlativo-box { border: 1.5px solid #000; padding: 5px 14px; font-weight: 700; font-size: 12px; margin-top: 22px; min-width: 190px; text-align: center; }
    .titulo-banner { border: 1.5px solid #000; text-align: center; font-size: 16px; font-weight: 800; letter-spacing: 0.6px; padding: 4px 0; margin: 8px 0 10px 0; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.grid th, table.grid td { border: 1.5px solid #000; padding: 5px 8px; vertical-align: middle; }
    .lbl { font-weight: 700; text-align: right; width: 24%; white-space: nowrap; font-size: 10.5px; }
    .val { font-weight: 600; font-size: 11px; }
    .concepto-row { display: flex; align-items: center; gap: 10px; margin: 8px 0 10px 0; }
    .concepto-lbl { font-weight: 700; white-space: nowrap; font-size: 11px; }
    .concepto-box { flex: 1; border: 1.5px solid #000; padding: 4px 10px; font-style: italic; font-weight: 600; text-align: center; font-size: 10.5px; letter-spacing: 0.3px; }
    .parrafo-legal-box { border: 1.5px solid #000; padding: 10px 14px; text-align: center; font-size: 10.5px; line-height: 1.5; margin-bottom: -1.5px; }
    .subtitulo-liq { border: 1.5px solid #000; text-align: center; font-weight: 800; font-size: 12px; padding: 4px 0; margin-bottom: -1.5px; letter-spacing: 0.4px; }
    table.liq { width: 100%; border-collapse: collapse; }
    table.liq th, table.liq td { border: 1.5px solid #000; padding: 5px 8px; }
    table.liq thead th { text-align: center; font-weight: 800; font-size: 11px; background: #fff; }
    .detalle-row td { border-top: none !important; border-bottom: none !important; padding: 4px 8px !important; font-size: 10.5px; }
    .detalle-row td.lbl-det { text-align: right; font-weight: 700; }
    .detalle-row td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .subtotal-row td { font-weight: 700; font-size: 11px; border-top: 1.5px solid #000 !important; border-bottom: none !important; }
    .gastos-row td { font-weight: 700; font-size: 11px; border-top: none !important; }
    .total-row td { font-weight: 800; font-size: 12px; border-top: 1.5px solid #000 !important; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .literal-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .literal-table td { border: 1.5px solid #000; padding: 6px 8px; font-size: 10.5px; }
    .obs-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .obs-table td { border: 1.5px solid #000; padding: 7px 10px; font-size: 10.5px; line-height: 1.4; }
    .firmas-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .firmas-table td { border: 1.5px solid #000; width: 33.33%; text-align: center; vertical-align: bottom; padding: 6px; }
    .firma-espacio { height: 54px; }
    .firma-cargo { border-top: 1.5px solid #000; font-size: 9.5px; font-weight: 700; padding-top: 5px; line-height: 1.3; }
    .pie-fecha { text-align: center; font-weight: 700; font-size: 11px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="top-header">
      <div class="brand-left">
        <img src="${logoUrl}" alt="Caja de Salud de Caminos" />
        <div class="brand-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES<br />
          ADMINISTRACIÓN REGIONAL: LA PAZ
        </div>
      </div>
      <div class="correlativo-box">Nº ${cargo.numeroNota}</div>
    </div>

    <div class="titulo-banner">NOTA DE CARGO</div>

    <table class="grid">
      <tr>
        <td class="lbl">GIRADO CONTRA:</td>
        <td class="val" colspan="3">${razon}</td>
      </tr>
      <tr>
        <td class="lbl">REPRESENTANTE LEGAL:</td>
        <td class="val" colspan="3">${representante}</td>
      </tr>
      <tr>
        <td class="lbl">DOMICILIO LEGAL:</td>
        <td class="val" colspan="3">${domicilio}</td>
      </tr>
      <tr>
        <td class="lbl">N° TELEFONO:</td>
        <td class="val" colspan="3">${telefono}</td>
      </tr>
      <tr>
        <td class="lbl">N.I.T.:</td>
        <td class="val" style="width: 26%;">${nit}</td>
        <td class="lbl" style="width: 22%;">N° PATRONAL:</td>
        <td class="val" style="width: 28%;">${patronal}</td>
      </tr>
    </table>

    <div class="concepto-row">
      <div class="concepto-lbl">Por el siguiente concepto:</div>
      <div class="concepto-box">APORTES DEVENGADOS, ACTUALIZACIONES, INTERESES Y MULTAS</div>
    </div>

    <div class="parrafo-legal-box">
      Nota de Cargo que se gira contra la empresa <strong>${razon}</strong>, por concepto de aportes devengados, actualizaciones, intereses y multas, por el período <strong>${rangoPeriodos}</strong>, en cumplimiento a la Ley Nº 10173 de 28 de marzo de 1972, Decreto Supremo Nº 25714 del 23 de marzo de 2000, Ley 2434 de 21 de diciembre de 2002, Decreto Ley 11477 del 10 de mayo de 1974 y Decreto Supremo Nº 20059 del 20 de febrero de 1984.
    </div>

    <div class="subtitulo-liq">LIQUIDACIÓN NOTA DE CARGO</div>

    <table class="liq">
      <thead>
        <tr>
          <th style="width: 48%;">DETALLE - CONCEPTO</th>
          <th style="width: 26%;">PARCIALES</th>
          <th style="width: 26%;">TOTALES</th>
        </tr>
      </thead>
      <tbody>
        <tr class="detalle-row">
          <td class="lbl-det">Aporte Patronal 10% S/Planillas</td>
          <td class="num">${fmt(aportePatronal)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Actualizaciones</td>
          <td class="num">${fmt(actualizaciones)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Intereses S/Aportes Devengados S/Anexo</td>
          <td class="num">${fmt(intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Multas 10% S/Intereses</td>
          <td class="num">${fmt(multa10Intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det" style="padding-bottom: 8px !important;">Multas 1% p/No presentación planillas</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmt(multa1NoPres)}</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmtTotal(montoBase)}</td>
        </tr>
        <tr class="subtotal-row">
          <td colspan="2" style="text-align: right;">Total Aportes, Intereses y Multas por Pagar</td>
          <td class="num">${fmtTotal(montoBase)}</td>
        </tr>
        <tr class="gastos-row">
          <td colspan="2" style="text-align: right;">3% Gastos Judiciales</td>
          <td class="num">${fmtTotal(gastosJudiciales)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2" style="text-align: right;">IMPORTE TOTAL NOTA DE CARGO Bs</td>
          <td class="num">${fmtTotal(totalNotaCargo)}</td>
        </tr>
      </tbody>
    </table>

    <table class="literal-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">LA SUMA DE:</td>
        <td style="font-weight: 700;">${this.montoALiteralBolivianos(totalNotaCargo)}</td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">OBSERVACIONES:</td>
        <td style="text-align: center;">${obsTexto}</td>
      </tr>
    </table>

    <table class="firmas-table">
      <tr>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">RESPONSABLE DE COTIZACIONES<br />REGIONAL</div>
        </td>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">DIRECTOR NACIONAL DE PLANIFICACIÓN O ADMINISTRADOR REGIONAL</div>
        </td>
        <td>
          <div class="firma-espacio"></div>
          <div class="firma-cargo">DIRECTOR GENERAL EJECUTIVO<br />O JEFE MÉDICO REGIONAL</div>
        </td>
      </tr>
    </table>

    <div class="pie-fecha">LUGAR Y FECHA DE EMISIÓN: ${this.formatearFechaLargaEmision(cargo.fechaEmision)}</div>
  </div>
</body>
</html>`;
    this.abrirVentanaImpresion(html);
  }

  imprimirInformeCoactivoPdf(informe: InformeProcesoCoactivo): void {
    const emp = this.empresas.find(e => e.mpr_id === informe.empresaId);
    const razon = emp?.mpr_razon_social || `Empresa #${informe.empresaId}`;
    const nit = emp?.mpr_nit || 'S/N';
    const fmt = (n: number) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>INFORME DE PROCESO COACTIVO ${informe.numeroInforme}</title>
  <style>
    @page { size: A4 portrait; margin: 18mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111827; line-height: 1.5; padding: 20px; }
    .header { text-align: center; border-bottom: 2px solid #1e293b; padding-bottom: 10px; margin-bottom: 20px; }
    .header h1 { font-size: 16px; margin: 0; color: #1e293b; }
    .header h2 { font-size: 14px; margin: 4px 0 0 0; }
    .meta { border: 1px solid #cbd5e1; padding: 12px 16px; border-radius: 6px; margin-bottom: 18px; }
    .monto-coactivo { background: #fee2e2; border: 2px solid #991b1b; padding: 12px 16px; border-radius: 6px; font-size: 15px; font-weight: 700; text-align: center; color: #991b1b; margin: 18px 0; }
    .firmas { margin-top: 50px; display: flex; justify-content: space-around; text-align: center; }
    .firma-linea { border-top: 1px solid #334155; width: 220px; padding-top: 6px; font-size: 11px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>CAJA DE SALUD DE CAMINOS Y R.A. — DIRECCIÓN JURÍDICA / COBRANZA COACTIVA</h1>
    <h2>INFORME TÉCNICO-LEGAL DE INICIO DE PROCESO COACTIVO Nº ${informe.numeroInforme}</h2>
  </div>
  <div class="meta">
    <div><strong>Empresa Ejecutada:</strong> ${razon}</div>
    <div><strong>Número de NIT:</strong> ${nit}</div>
    <div><strong>Fecha de Emisión:</strong> ${informe.fechaEmision}</div>
    <div><strong>Estado Procesal:</strong> <strong>${informe.estadoProceso}</strong></div>
    <div><strong>Antecedentes / Períodos:</strong> ${informe.detallePeriodos || ''}</div>
    <div><strong>Fundamento Legal:</strong> ${informe.observaciones || 'Agotada la vía administrativa o resuelto el convenio por incumplimiento (D.S. 25714).'}</div>
  </div>
  <div class="monto-coactivo">
    CUANTÍA TOTAL EN EJECUCIÓN COACTIVA: Bs ${fmt(informe.montoCoactivo)}
  </div>
  <p>Habiéndose agotado los plazos de ley (o habiendo operado la condición resolutoria del Convenio de Pago conforme al D.S. 25714), se remite antecedentes a <strong>Asesoría Legal</strong> para la interposición de la Demanda Coactiva Social, solicitud de retención de fondos ante la ASFI, anotación preventiva de bienes y mantenimiento del <strong>Bloqueo Preventivo de Prestaciones Médicas</strong> (atención exclusiva de emergencias).</p>
  <div class="firmas">
    <div class="firma-linea">Unidad de Cotizaciones y Control de Mora</div>
    <div class="firma-linea">Asesoría Legal — Cobranza Coactiva CSCyRA</div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;
    this.abrirVentanaImpresion(html);
  }
}
