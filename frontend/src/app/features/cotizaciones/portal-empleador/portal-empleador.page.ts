import { Component, OnInit, OnDestroy, inject, HostListener, ElementRef, ViewChild, ChangeDetectorRef } from '@angular/core';
import { PortalTourService } from './portal-tour.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ThemeService } from '../../../core/services/theme.service';
import { StorageService } from '../../../core/services/storage.service';
import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { EmpresaPortal, ProcesoCoactivoPortal } from '../../../core/models/empresa-portal.model';
import { RepresentantePagador, SeleccionPagador, TrabajadorPagador } from '../../../core/models/representante-pagador.model';
import {
  CotizacionesService,
  DiagnosticoPeriodosPortal,
  PeriodoSugeridoPortal
} from '../../../core/services/cotizaciones.service';
import { AlertController, IonContent, LoadingController, ToastController } from '@ionic/angular';
import { numeroALetras } from '../../../core/utils/numero-a-letras.util';
import { GrupoDeclaracionPortal, PrevisualizacionMoraPortal, ResultadoMoraPortal } from '../../../core/models/liquidacion-portal.model';
import { datosPdfPortal, ExpedienteDocumentalPortal } from '../planillas/documentos-portal';
import { Subscription, catchError, firstValueFrom, of, switchMap, map } from 'rxjs';
import { ConvalidacionPortal, ValidacionPlanillasService } from './validacion-planillas.service';
import { DocumentoRegistrado, DocumentosEmitidosService } from '../../../core/services/documentos-emitidos.service';
import {
  DatosDocumentosPortalPdf,
  DocumentoPortalPdfItem,
  PortalDocumentosPdfService,
  TipoDocumentoPortalPdf,
  TrabajadorPdfItem,
} from './services/portal-documentos-pdf.service';

export interface TrabajadorGrilla {
  nro: number;
  ci: string;
  apellidosNombres: string;
  paisNacionalidad?: string;
  fechaNacimiento?: string;
  sexo: string;
  cargo: string;
  tipoPersonal?: 'PERMANENTE' | 'EVENTUAL' | 'RENTISTA';
  fechaIngreso?: string;
  horasDia?: number;
  diasPagados: number;
  haberBasico: number;
  bonoAntiguedad: number;
  bonoProduccion: number;
  subsidioFrontera: number;
  trabajoExtraordinario: number;
  pagoDominical: number;
  otrosBonos: number;
  totalGanado: number;
  afp?: number;
  rcIva?: number;
  otrosDescuentos?: number;
  totalDescuentos?: number;
  liquidoPagable?: number;
  firma?: string;
  itemBaja?: string;
  cuentaBancariaEnmascarada?: string;
  estructuraProgramatica?: string;
  origenSigep?: boolean;
  esMenorSmn?: boolean;
  totalBonos?: number;
  diferenciaSmn?: number;
  aporteHaberBasico10?: number;
  aporteBonos10?: number;
  aporteGeneral10?: number;
  aporteDiferencia10?: number;
  aporteTotalTrabajador?: number;
  condicionLegal?: string;
}

type PasoPortal = 1 | 2 | 3 | 4 | 5;
type VistaPortal = 'inicio' | 'asistente' | 'historial' | 'notaria' | 'validacion' | 'notificaciones' | 'guia' | 'reglamento' | 'endeudamiento';
type VistaIdentificacion = 'expandida' | 'compacta' | 'contraida';

interface ContextoRectificacionPortal {
  gestion: number;
  mes: number;
  estado: string;
  codigoAnterior: string | null;
  motivo: string | null;
  fechaDecision: string | null;
}

const PREFERENCIA_IDENTIFICACION = 'portal_vista_identificacion';
const VISTAS_IDENTIFICACION: Record<VistaIdentificacion, { siguiente: VistaIdentificacion; etiqueta: string; icono: string }> = {
  expandida: { siguiente: 'compacta', etiqueta: 'Compactar identificación', icono: 'chevron-back-outline' },
  compacta: { siguiente: 'contraida', etiqueta: 'Contraer identificación', icono: 'chevron-back-outline' },
  contraida: { siguiente: 'expandida', etiqueta: 'Expandir identificación', icono: 'chevron-forward-outline' }
};

interface PeriodoEnPreparacion {
  gestion: number;
  mes: number;
  borrador?: ReturnType<PortalEmpleadorPage['capturarPeriodo']>;
  revision?: {
    verificacion: string;
    solicitud: ReturnType<PortalEmpleadorPage['crearSolicitudPeriodo']>;
    portal: ExpedienteDocumentalPortal['portal'];
  };
}
type DeclaracionPresentada = ExpedienteDocumentalPortal['portal'] & {
  codigoTramite: string;
  presentadaEn: string;
  periodoGestion: number;
  periodoMes: number;
};
type PeriodoVerificado = PeriodoEnPreparacion & { revision: NonNullable<PeriodoEnPreparacion['revision']> };

@Component({
  standalone: false,
  selector: 'app-portal-empleador',
  templateUrl: './portal-empleador.page.html',
  styleUrls: [
    './portal-empleador.page.scss',
    './portal-empleador.forms.scss',
    './portal-empleador.documents.scss',
    './portal-empleador.responsive.scss',
    './portal-empleador.liquidacion.scss',
    './portal-empleador.material.scss',
    './portal-empleador.nomina.scss'
  ]
})
export class PortalEmpleadorPage implements OnInit, OnDestroy {
  private readonly validacionPlanillas = inject(ValidacionPlanillasService);
  convalidaciones: Record<string, ConvalidacionPortal> = {};
  contextoRectificacion: ContextoRectificacionPortal | null = null;
  pagadorAnteriorRectificacion: (Partial<RepresentantePagador> & { personaId?: number | null }) | null = null;
  private formularioBaseRectificacion: Record<string, any> | null = null;
  get esEmpresaPublica(): boolean { return this.empresaActiva?.contextoEmpresa === 'PUBLICO'; }
  get periodoValidacion(): string { return `${this.gestion}-${String(this.mes).padStart(2, '0')}`; }
  get convalidacionActual(): ConvalidacionPortal | undefined { return this.convalidaciones[this.periodoValidacion]; }
  get declaracionesRequierenAtencion(): any[] {
    return (this.misDeclaraciones || []).filter(d => {
      const est = String(d?.estado || d?.pls_estado || '').toUpperCase();
      return est === 'RECHAZADA' || est === 'OBSERVADA';
    });
  }
  etiquetaEstadoConvalidacion(estado?: string): string {
    switch (estado) {
      case 'VALIDADA': return 'Convalidada';
      case 'SIN_PLANILLA': return 'Sin planilla cargada';
      case 'REVALIDACION_REQUERIDA': return 'Revalidación requerida tras rechazo';
      case 'VIGENCIA_PERDIDA': return 'Vigencia perdida por cambios en Afiliaciones';
      case 'OBSERVADA': return 'Observada';
      case 'EN_SUBSANACION': return 'En subsanación';
      case 'PENDIENTE_REGULARIZACION': return 'Pendiente de regularización en Afiliaciones';
      default: return estado || 'Pendiente';
    }
  }
  abrirSubsanacion(): void {
    const id = this.convalidacionActual?.estado === 'SIN_PLANILLA' ? null : (this.convalidacionActual?.id ?? null);
    this.abrirVistaDashboard('validacion', id);
  }
  retomarDesdeConvalidacion(periodoIso: string): void {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodoIso || '');
    if (match) {
      const gestion = Number(match[1]);
      const mes = Number(match[2]);
      delete this.convalidaciones[periodoIso];
      this.vistaDashboard = 'asistente';
      this.menuMovilAbierto = false;
      const sugerido = this.diagnosticoPeriodos?.periodos.find(p => p.gestion === gestion && p.mes === mes);
      if (!this.diagnosticoPeriodos || (sugerido && this.puedeSeleccionarPeriodo(sugerido))) {
        const objetivo = { gestion, mes };
        this.periodosSeleccionados = [objetivo];
        this.abrirPeriodo(objetivo);
        return;
      }
    }
    this.abrirVistaDashboard('asistente');
  }
  salirContextoRectificacion(): void {
    this.contextoRectificacion = null;
    this.pagadorAnteriorRectificacion = null;
    this.formularioBaseRectificacion = null;
    this.abrirVistaDashboard('historial');
  }
  @HostListener('window:portal-sesion-expirada') sesionExpirada(): void { this.cerrarSesion(); this.mostrarAlerta('Sesión finalizada', 'Inicie sesión nuevamente con sus credenciales patronales.'); }
  vistaAmpliadaTabla: 'nomina' | 'smn' | null = null;

  modalProcesoCoactivoAbierto = false;

  get cuentaCongelada(): boolean {
    return Boolean(this.empresaActiva?.congelada || this.empresaActiva?.congelamiento);
  }

  get infoCongelamiento(): { fechaCongelamiento?: string | null; motivo?: string | null; numeroInforme?: string | null } | null {
    return this.empresaActiva?.congelamiento || null;
  }

  get procesoCoactivoActivo(): boolean {
    return !this.cuentaCongelada && Boolean(this.empresaActiva?.procesoCoactivo?.activo);
  }

  get infoProcesoCoactivo(): ProcesoCoactivoPortal | null {
    return this.empresaActiva?.procesoCoactivo || null;
  }

  cerrarModalProcesoCoactivo(): void {
    this.modalProcesoCoactivoAbierto = false;
    this.programarGuia();
    this.vistaDashboard = 'historial';
    if (this.empresaActiva) {
      this.cargarMisDeclaraciones();
    }
  }

  mostrarAvisoProcesoCoactivo(): void {
    const pc = this.infoProcesoCoactivo;
    const periodos = pc?.periodosTexto || 'períodos en mora';
    const fecha = pc?.fechaInicio || 'fecha registrada';
    void this.mostrarAlerta(
      'Proceso Coactivo pendiente',
      `No puede declarar períodos porque cuenta con un Proceso Coactivo pendiente correspondiente a ${periodos} (iniciado el ${fecha}), debiendo apersonarse a la Oficina Nacional (6 de Obrajes, Rincón Alto) para conciliar.`
    );
  }

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private origenVistaAmpliada?: HTMLButtonElement;
  private readonly storage = inject(StorageService);
  private preferenciaIdentificacion = this.leerVistaIdentificacion();
  private readonly consultaPantallaEstrecha = window.matchMedia('(max-width: 760px)');
  private pantallaEstrecha = this.consultaPantallaEstrecha.matches;

  // Anchos de lectura para las columnas que no forman parte de la identificación.
  readonly anchosNomina = [116, 120, 78, 174, 120, 92, 92, 130, 122, 122, 116, 136, 144, 112, 132, 118, 104, 108, 132, 130, 112, 168, 134];
  readonly anchosSmn = [172, 126, 128, 126, 136, 144, 136, 144, 188];
  readonly anchoDatosNomina = this.anchosNomina.reduce((suma, ancho) => suma + ancho, 0);
  readonly anchoDatosSmn = this.anchosSmn.reduce((suma, ancho) => suma + ancho, 0);
  filaNominaSeleccionada: TrabajadorGrilla | null = null;

  get vistaIdentificacion(): VistaIdentificacion {
    return this.preferenciaIdentificacion ?? (this.pantallaEstrecha ? 'compacta' : 'expandida');
  }

  get accionIdentificacion() {
    return VISTAS_IDENTIFICACION[this.vistaIdentificacion];
  }

  @HostListener('window:resize')
  actualizarVistaIdentificacion(): void {
    this.pantallaEstrecha = this.consultaPantallaEstrecha.matches;
  }

  alternarIdentificacion(): void {
    this.preferenciaIdentificacion = this.accionIdentificacion.siguiente;
    try {
      this.storage.guardar(PREFERENCIA_IDENTIFICACION, this.preferenciaIdentificacion);
    } catch {
      // La vista sigue funcionando si el navegador bloquea el almacenamiento.
    }
  }

  private leerVistaIdentificacion(): VistaIdentificacion | null {
    try {
      const valor = this.storage.obtener<VistaIdentificacion>(PREFERENCIA_IDENTIFICACION);
      return valor && Object.prototype.hasOwnProperty.call(VISTAS_IDENTIFICACION, valor) ? valor : null;
    } catch {
      return null;
    }
  }

  consultarIdentificacion(trabajador: TrabajadorGrilla, numero: number): void {
    void this.mostrarAlerta(
      `Identificación del trabajador N.º ${numero}`,
      `${trabajador.apellidosNombres}\nDocumento de identidad: ${trabajador.ci}`
    );
  }

  seleccionarFilaNomina(evento: Event, trabajadores: TrabajadorGrilla[]): void {
    const destino = evento.target;
    if (!(destino instanceof Element)) return;
    const fila = destino.closest<HTMLTableRowElement>('tbody tr');
    if (fila) this.filaNominaSeleccionada = trabajadores[fila.sectionRowIndex] ?? null;
  }

  mantenerFocoNominaVisible(evento: FocusEvent, trabajadores: TrabajadorGrilla[]): void {
    const caja = evento.currentTarget;
    const control = evento.target;
    if (!(caja instanceof HTMLElement) || !(control instanceof HTMLElement) || !control.closest('tbody')) return;
    this.seleccionarFilaNomina(evento, trabajadores);

    requestAnimationFrame(() => {
      if (document.activeElement !== control || !caja.isConnected) return;
      const limite = caja.getBoundingClientRect();
      const campo = control.getBoundingClientRect();
      const cabecera = caja.querySelector('thead')?.getBoundingClientRect().height ?? 0;
      const vidrio = caja.parentElement?.querySelector('.identificacion-vidrio')?.getBoundingClientRect().width ?? 0;
      const arriba = limite.top + caja.clientTop + cabecera + 4;
      const abajo = limite.top + caja.clientTop + caja.clientHeight - 4;
      caja.scrollTop += Math.min(0, campo.top - arriba) || Math.max(0, campo.bottom - abajo);

      if (control.closest('.fija-numero, .fija-ci, .fija-nombre')) return;
      const izquierda = limite.left + caja.clientLeft + vidrio + 4;
      const derecha = limite.left + caja.clientLeft + caja.clientWidth - 4;
      caja.scrollLeft += Math.min(0, campo.left - izquierda) || Math.max(0, campo.right - derecha);
    });
  }

  toggleVistaAmpliada(tabla: 'nomina' | 'smn', origen: HTMLButtonElement): void {
    if (this.vistaAmpliadaTabla === tabla) {
      this.cerrarVistaAmpliada();
      return;
    }
    this.origenVistaAmpliada = origen;
    this.vistaAmpliadaTabla = tabla;
    requestAnimationFrame(() => {
      this.elemento.nativeElement.querySelector<HTMLButtonElement>('.table-expand-wrapper.is-expanded .is-close')
        ?.focus({ preventScroll: true });
    });
  }

  cerrarVistaAmpliada(): void {
    this.vistaAmpliadaTabla = null;
    const origen = this.origenVistaAmpliada;
    this.origenVistaAmpliada = undefined;
    requestAnimationFrame(() => origen?.focus({ preventScroll: true }));
  }

  cerrarCicloFocoTabla(desdeInicio: boolean): void {
    const vista = this.elemento.nativeElement.querySelector('.table-expand-wrapper.is-expanded');
    if (!vista) return;
    if (!desdeInicio) {
      vista.querySelector<HTMLButtonElement>('.is-close')?.focus();
      return;
    }
    const ultimaFila = vista.querySelector('tbody tr:last-child');
    const controles = ultimaFila?.querySelectorAll<HTMLElement>('button, input, select');
    const ultimo = controles?.item(controles.length - 1);
    (ultimo || vista.querySelector<HTMLButtonElement>('.identificacion-control'))?.focus();
  }
  private readonly tiempoRealPortal = inject(TiempoRealPlanillasService);
  private canalPortal?: Subscription;
  conectadoPortal = false;
  versionPortal = 0;
  private clavePresentacion = '';
  errorDeclaraciones = '';
  private consultaHistorial?: Subscription;
  habilitacionConvenio: {
    habilitado: boolean;
    avisoAfiliacionesConfirmado: boolean;
    mesesHabilitados: string[];
    cotBloqueado: boolean;
    todasCuotasPagadas: boolean;
  } | null = null;
  senalConvenioPortal: {
    tieneConvenioActivo: boolean;
    habilitarImpresionUltimaPlanilla: boolean;
    cuotasTotales: number;
    cuotasPagadas: number;
    todasCuotasPagadas: boolean;
    puedeGenerarCot: boolean;
    convenio: {
      id: number;
      numeroConvenio: string;
      fechaSuscripcion: string;
      estado: string;
    } | null;
    proximaCuota?: {
      id: number;
      numeroCuota: number;
      fechaVencimiento: string;
      cuotaBaseBs: number;
      cuotaUfv: number;
      ufvBase: number;
      fechaDeposito: string;
      ufvDia: number;
      ufvDisponible: boolean;
      ultimaFechaBcb: string | null;
      mensajeErrorUfv: string;
      montoActualizadoBs: number;
      diferenciaUfvBs: number;
      banco: string;
      cuentaFiscal: string;
      empresaNombre: string;
      nit: string;
      numeroPatronal: string;
      representanteLegal: string;
    } | null;
    ultimaPlanillaPresentada: {
      id: number;
      periodoGestion: number;
      periodoMes: number;
      periodoTexto: string;
      fechaPresentacion?: string;
      estado: string;
      totalAporte: number;
    } | null;
    mesesAdeudados: Array<{ planillaId: number; periodoGestion: number; periodoMes: number; periodoTexto: string; estado: string; totalAporte: number }>;
  } | null = null;
  private avisoHabilitacionMostradoParaEmpresaId: number | null = null;
  fechaDepositoCuotaPortal = '';
  visorOrdenCuotaPortal: {
    titulo: string;
    subtitulo: string;
    urlSegura: SafeResourceUrl;
    rawUrl: string;
    nombreArchivo: string;
  } | null = null;

  get cotBloqueadoPorConvenio(): boolean {
    const porHabilitacion = Boolean(this.habilitacionConvenio?.habilitado && this.habilitacionConvenio?.cotBloqueado);
    const porConvenioActivo = Boolean(this.senalConvenioPortal?.tieneConvenioActivo && !this.senalConvenioPortal?.puedeGenerarCot);
    return porHabilitacion || porConvenioActivo;
  }

  esCotBloqueadoParaDocumento(datos?: DatosDocumentosPortalPdf | null): boolean {
    if (!this.cotBloqueadoPorConvenio) return false;
    if (!datos) return true;
    const etiquetaDoc = `${this.nombreMes(datos.mes)} ${datos.gestion}`.toLowerCase();
    const mesesHab = (this.habilitacionConvenio?.mesesHabilitados || []).map(m => String(m || '').trim().toLowerCase());
    const mesesConv = (this.senalConvenioPortal?.mesesAdeudados || []).map(m => `${this.nombreMes(m.periodoMes)} ${m.periodoGestion}`.toLowerCase());
    const listaBloqueados = [...new Set([...mesesHab, ...mesesConv])];
    // Si existen meses específicos en mora/plan de pagos, bloquear COT-01 SOLO para esos meses;
    // los meses posteriores nuevos (ej. Diciembre) pueden emitir su COT-01 normalmente tras suscribir el Plan de Pagos.
    if (listaBloqueados.length > 0) {
      return listaBloqueados.includes(etiquetaDoc);
    }
    return true;
  }
  iniciarTiempoReal(): void {
    this.canalPortal?.unsubscribe();
    this.canalPortal = this.tiempoRealPortal.observar(true).subscribe(e => {
      this.conectadoPortal = e.conectado;
      if (e.cambio && this.pantalla === 'dashboard' && !this.cargandoDeclaraciones) { this.cargarMisDeclaraciones(); this.cargarPeriodosSugeridos(true); }
    });
  }
  // Estado exclusivamente visual del menú; no interviene en el trámite.
  menuCompacto = false;
  menuMovilAbierto = false;

  // Estado de navegación
  pantalla: 'login' | 'cambio-password' | 'dashboard' = 'login';
  vistaDashboard: VistaPortal = 'inicio';
  eventoMenuSuperior: MouseEvent | null = null;
  borradorValidacionId: string | null = null;
  get opcionesMenuSuperior(): readonly VistaPortal[] {
    return this.esEmpresaPublica
      ? ['inicio', 'asistente', 'historial', 'validacion', 'notificaciones', 'guia', 'reglamento', 'notaria']
      : ['inicio', 'asistente', 'historial', 'notaria'];
  }
  get titulosVista(): Record<VistaPortal, string> {
    return {
      inicio: 'Inicio',
      asistente: 'Nueva declaración',
      historial: 'Mis declaraciones',
      notaria: 'Notaría',
      validacion: 'Validación de Planilla Salarial',
      notificaciones: 'Notificaciones',
      guia: 'Guía de usuario',
      reglamento: 'Reglamento',
      endeudamiento: 'Planillas de Endeudamiento',
    };
  }
  periodoEndeudamientoActivo: { gestion: number; mes: number; label: string } | null = null;
  nominaEndeudamiento: Array<{
    nro: number;
    ci: string;
    apellidosNombres: string;
    sexo: string;
    cargo: string;
    fechaIngreso: string;
    horasDia: number;
    diasPagados: number;
    haberBasico: number;
    bonoAntiguedad: number;
    bonoProduccion: number;
    subsidioFrontera: number;
    trabajoExtraordinario: number;
    pagoDominical: number;
    otrosBonos: number;
    totalGanado: number;
    afp: number;
    rcIva: number;
    otrosDescuentos: number;
    liquidoPagable: number;
    esMenorSmn: boolean;
    diferenciaSmn: number;
    aporteGeneral10: number;
    aporteDiferencia10: number;
    aporte10: number;
  }> = [];
  cargandoNominaEndeudamiento = false;
  enviandoPlanillaEndeudamiento = false;
  imprimiendoPlanillaEndeudamiento = false;
  mensajeExitoEndeudamiento = '';
  mesesEndeudamientoSubidosLocal: Record<string, boolean> = {};
  pasoActual: PasoPortal = 1;
  periodosSeleccionados: PeriodoEnPreparacion[] = [];
  conformidad = false;
  verificandoPeriodo = false;
  errorVerificacion = '';
  errorPresentacion = '';
  private consultaNomina?: Subscription;
  private confirmacionPortal?: Subscription;
  private consultaPeriodos?: Subscription;
  @ViewChild(IonContent) private contenido?: IonContent;
  @ViewChild('tituloLiquidacionMora') private tituloLiquidacionMora?: ElementRef<HTMLHeadingElement>;

  // Acceso Patronal
  patronalInput: string = '';
  passwordInput: string = '';
  cargandoLogin: boolean = false;

  // Cambio forzoso de clave
  passwordActual: string = '';
  passwordNuevo: string = '';
  passwordConfirmar: string = '';
  cargandoCambioPassword: boolean = false;

  // Sesión Activa
  empresaActiva: EmpresaPortal | null = null;
  tokenPortal: string | null = null;

  // Parámetros de Período (se calculan según la fecha civil de Bolivia o el diagnóstico del servidor)
  private readonly hoyBoliviaIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  gestion: number = Number(this.hoyBoliviaIso.slice(0, 4));
  mes: number = Number(this.hoyBoliviaIso.slice(5, 7));
  diagnosticoPeriodos: DiagnosticoPeriodosPortal | null = null;
  cargandoPeriodos: boolean = false;
  mostrarTodosPeriodos: boolean = false;
  meses = [
    { valor: 1, nombre: 'Enero' },
    { valor: 2, nombre: 'Febrero' },
    { valor: 3, nombre: 'Marzo' },
    { valor: 4, nombre: 'Abril' },
    { valor: 5, nombre: 'Mayo' },
    { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' },
    { valor: 8, nombre: 'Agosto' },
    { valor: 9, nombre: 'Septiembre' },
    { valor: 10, nombre: 'Octubre' },
    { valor: 11, nombre: 'Noviembre' },
    { valor: 12, nombre: 'Diciembre' }
  ];

  // Datos de Nómina y Grilla
  trabajadoresGrilla: TrabajadorGrilla[] = [];
  trabajadoresBajoSmnLista: TrabajadorGrilla[] = [];
  cargandoAutogeneracion: boolean = false;
  declarandoEnLinea: boolean = false;
  origenAutogeneracion: string = '';
  descripcionOrigen: string = '';

  totalesGrilla: any = {
    totalTrabajadores: 0,
    trabajadoresBajoSmn: 0,
    totalHaberBasico: 0,
    totalBonoAntiguedad: 0,
    totalBonoProduccion: 0,
    totalSubsidioFrontera: 0,
    totalTrabajoExtraordinario: 0,
    totalPagoDominical: 0,
    totalOtrosBonos: 0,
    totalGanadoGlobal: 0,
    subtotalPlanillaGeneral: 0,
    subtotalPlanillaDiferencia: 0,
    totalConsolidadoAporte: 0,
    totalAfp1271: 0,
    totalRcIva: 0,
    totalOtrosDescuentos: 0,
    totalDescuentosGlobal: 0,
    totalLiquidoPagable: 0,
  };

  // ==============================================================
  // FORMULARIO OFICIAL FORM. COT. 01 (CSCyRA / D.S. 25714)
  // ==============================================================
  // (A) Identificación del Empleador
  empresaZona: string = 'Sopocachi';
  empresaCalle: string = 'Av. 20 de Octubre';
  empresaNro: string = '2450';
  empresaEmail: string = 'contacto@empresa.bo';
  empresaTelefono: string = '2-2415890';

  // (B) Formularios Anexos
  tipoTramiteCot01: 'REGULAR' | 'RECTIFICATORIA' | 'INSPECCION' = 'REGULAR';
  formCot02Nro: string = '';
  formCot03Nro: string = '';
  formularioInspeccion: string = '';

  // (C) Determinación de la Base Cotizable (7 Filas Oficiales)
  seccionC = {
    permanentes: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '02', importe: 0 },
    eventuales: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '03', importe: 0 },
    rentistas: { nro: 0, totalPlanilla: 0, aportePct: 3, cod: '04', importe: 0 },
    voluntarios: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '05', importe: 0 },
    transferencia: { nro: 0, totalPlanilla: 0, aportePct: 0, cod: '06', importe: 0 },
    diferenciaSmn: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '07', importe: 0 },
    totalCotizaciones: { nro: 0, totalPlanilla: 0, cod: '08', importe: 0 },
    get otros() { return this.transferencia; },
  };

  // (D) Recargos y Liquidación de Mora (Decreto Supremo 25714 del 23/03/2000 y Ley 2434)
  esPeriodoEnMora: boolean = false;
  fechaLimitePresentacion: Date | null = null;
  diasMora: number = 0;
  mesesMora: number = 0;

  // Parámetros oficiales de la Hoja de Control de Empresas CSCyRA
  regionalMora: string = 'REGIONAL LA PAZ';
  regionalesDisponibles: string[] = [
    'REGIONAL LA PAZ',
    'REGIONAL SANTA CRUZ',
    'REGIONAL COCHABAMBA',
    'REGIONAL ORURO',
    'REGIONAL POTOSÍ',
    'REGIONAL CHUQUISACA',
    'REGIONAL TARIJA',
    'REGIONAL BENI',
    'REGIONAL PANDO'
  ];
  fechaObligacionFormalMora: string = '';
  fechaPagoMora: string = '';
  fechaAnteriorPagoMora: string = '';
  diasRetrasoMora: number = 0;
  tasaInteresAnualMora: number = 0.0999; // 9.99% anual bancaria comercial
  ufvFechaObligacion: number | null = null;
  ufvFechaAnteriorPago: number | null = null;
  previsualizacionMora: PrevisualizacionMoraPortal | null = null;
  cargandoUfv = false;
  errorUfv = '';
  liquidacionDisponible = false;
  private consultaMora?: Subscription;
  private claveLiquidacion = '';
  private versionConsulta = 0;
  private temporizadorMora?: ReturnType<typeof setTimeout>;
  private temporizadorGuia?: ReturnType<typeof setTimeout>;
  private readonly portalTour = inject(PortalTourService);
  private readonly detectorCambios = inject(ChangeDetectorRef);

  iniciarGuiaInteractiva(): void {
    this.programarGuia(true);
  }

  private programarGuia(manual = false): void {
    const empresa = this.empresaActiva;
    if (!empresa || this.pantalla !== 'dashboard' || this.cuentaCongelada || this.modalProcesoCoactivoAbierto) return;
    const empresaKey = String(empresa.id);
    if (!manual && !this.portalTour.debeMostrarAutomaticamente(empresaKey)) return;

    clearTimeout(this.temporizadorGuia);
    this.temporizadorGuia = setTimeout(() => {
      if (this.empresaActiva?.id !== empresa.id || this.pantalla !== 'dashboard' || this.cuentaCongelada || this.modalProcesoCoactivoAbierto) return;
      if (this.vistaDashboard === 'inicio') {
        this.abrirVistaDashboard(this.procesoCoactivoActivo ? 'historial' : 'asistente');
        this.detectorCambios.detectChanges();
      }
      this.portalTour.iniciarTour({ empresaKey, manual, procesoCoactivoActivo: this.procesoCoactivoActivo, empresaPublica: this.esEmpresaPublica });
    }, manual ? 0 : 500);
  }

  private cancelarGuia(): void {
    clearTimeout(this.temporizadorGuia);
    this.portalTour.destruirTour();
  }
  private readonly sanitizer = inject(DomSanitizer);
  private focoAnteriorPdf?: HTMLElement;

  @ViewChild('ventanaPdf') set ventanaPdf(ventana: ElementRef<HTMLElement> | undefined) {
    if (!ventana) return;
    this.focoAnteriorPdf = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    requestAnimationFrame(() => ventana.nativeElement.querySelector<HTMLButtonElement>('.btn-close-preview')?.focus());
  }

  @HostListener('document:keydown', ['$event'])
  controlarTecladoPdf(evento: KeyboardEvent): void {
    if (!this.visorPdfPortal) return;
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cerrarPrevisualizacionPdf();
      return;
    }
    if (evento.key !== 'Tab') return;
    const ventana = this.elemento.nativeElement.querySelector<HTMLElement>('.pdf-preview-modal-window');
    const controles = Array.from(ventana?.querySelectorAll<HTMLElement>('button:not(:disabled), iframe') || []);
    const destino = evento.shiftKey ? controles[controles.length - 1] : controles[0];
    const limite = evento.shiftKey ? controles[0] : controles[controles.length - 1];
    if (destino && (document.activeElement === limite || !ventana?.contains(document.activeElement))) {
      evento.preventDefault();
      destino.focus();
    }
  }

  visorPdfPortal: {
    abierto: boolean;
    tipo?: TipoDocumentoPortalPdf;
    titulo: string;
    nombreArchivo: string;
    desdeHistorial: boolean;
    datos?: DatosDocumentosPortalPdf;
    blobUrl: string;
    urlSegura: SafeResourceUrl;
  } | null = null;

  private restauracionSesion?: Subscription;

  ngOnDestroy(): void {
    this.cancelarGuia();
    this.restauracionSesion?.unsubscribe();
    this.consultaPagador?.unsubscribe();
    this.cerrarPrevisualizacionPdf();
    this.consultaDocumentosHistorial?.unsubscribe();
    this.consultaRegistroDocumental?.unsubscribe();
    this.canalPortal?.unsubscribe(); this.consultaHistorial?.unsubscribe();
    this.consultaMora?.unsubscribe();
    this.consultaNomina?.unsubscribe();
    this.confirmacionPortal?.unsubscribe();
    this.consultaPeriodos?.unsubscribe();
    clearTimeout(this.temporizadorMora);
  }

  factorUfvMora: number = 1.0;
  salarioCotizableUltimaPlanilla: number = 0;
  cotizacionUltimaPlanilla: number = 0;
  cotizacionUltimaActualizada: number = 0;
  aporteBaseMora: number = 0;
  aporteActualizadoMora: number = 0;
  actualizacionMora: number = 0;
  interesMora: number = 0;
  multa10InteresMora: number = 0;
  multa1PorcientoPlazoMora: number = 0;
  totalRecargosMora: number = 0;
  gastosJudicialesMora: number = 0;
  totalLiquidacionMora: number = 0;

  seccionD = {
    actualizacionUfv: { cod: '09', importe: 0 },
    intereses: { cod: '10', importe: 0 },
    multaInteres10: { cod: '11', importe: 0 },
    multaPresentacionTardia: { cod: '12', importe: 0 },
    totalRecargos: { cod: '13', importe: 0 },
  };

  // (E) Importe a Cancelar
  importeTotalACancelar: number = 0;
  importeTotalEnLetras: string = 'CERO 00/100 BS.';

  // (F) Declaración Jurada (Art. 59 Inciso i D.L. 13214)
  nombreRepresentanteLegal: string = '';
  ciRepresentanteLegal: string = '';
  fechaDeclaracionTexto: string = '';

  // Resultado de Declaración y Código CUT / NTC
  declaracionFinalizada: DeclaracionPresentada[] | null = null;
  documentosRevision: DatosDocumentosPortalPdf[] = [];
  liquidacionConjunta: DocumentoPortalPdfItem | null = null;
  codigoTramiteCut: string = '';
  codigoTramitePreliminar: string = '';
  fechaDeclaracion: string = new Date().toLocaleDateString('es-BO');
  generandoPdf: boolean = false;

  get codigoTramiteVisible(): string {
    if (this.codigoTramiteCut) return this.codigoTramiteCut;
    if (this.codigoTramitePreliminar) return this.codigoTramitePreliminar;
    const sigla = this.obtenerSiglaRegionalActual();
    const yy = String(this.gestion || new Date().getFullYear()).slice(-2);
    return `NTC-${sigla}-${yy}-000001`;
  }

  get tipoEmpresaTexto(): string {
    switch (this.empresaActiva?.contextoEmpresa) {
      case 'PUBLICO': return 'PÚBLICA';
      case 'PRIVADO': return 'PRIVADA';
      default: return 'SIN SEGMENTAR';
    }
  }

  private obtenerSiglaRegionalActual(): string {
    const limpio = String(this.regionalMora || 'REGIONAL LA PAZ')
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (limpio.includes('SANTA CRUZ') || limpio === 'SC') return 'SC';
    if (limpio.includes('COCHABAMBA') || limpio === 'CB') return 'CB';
    if (limpio.includes('ORURO') || limpio === 'OR') return 'OR';
    if (limpio.includes('POTOSI') || limpio === 'PT') return 'PT';
    if (limpio.includes('CHUQUISACA') || limpio.includes('SUCRE') || limpio === 'CH') return 'CH';
    if (limpio.includes('TARIJA') || limpio === 'TJ') return 'TJ';
    if (limpio.includes('BENI') || limpio === 'BN') return 'BN';
    if (limpio.includes('PANDO') || limpio === 'PA') return 'PA';
    return 'LP';
  }

  // Historial
  misDeclaraciones: any[] = [];
  cargandoDeclaraciones: boolean = false;
  documentoHistorialSeleccionado: DatosDocumentosPortalPdf | null = null;
  pagadorPresentacion: SeleccionPagador | null = null;
  trabajadoresPagador: TrabajadorPagador[] = [];
  pagadorHistorial: RepresentantePagador | null = null;
  trabajadoresPagadorHistorial: TrabajadorPagador[] = [];
  nuevoPagador: SeleccionPagador | null = null;
  editandoPagador = false;
  cargandoPagador = false;
  errorPagador = '';
  private consultaPagador?: Subscription;
  historialEsBorrador = false;
  imprimiendoHistorial = false;
  omitirLiquidacionImpresion = false;
  botonDocumentosHistorial?: HTMLButtonElement;
  @ViewChild('panelDocumentosHistorial') private panelDocumentosHistorial?: ElementRef<HTMLElement>;
  private consultaDocumentosHistorial?: Subscription;
  documentosRegistrados: DocumentoRegistrado[] = [];
  errorRegistroDocumental = false;
  private consultaRegistroDocumental?: Subscription;

  readonly SMN_VIGENTE = 3300.0;
  private readonly cotizacionesService = inject(CotizacionesService);
  private readonly router = inject(Router);
  private readonly alertCtrl = inject(AlertController);
  private readonly loadingCtrl = inject(LoadingController);
  private readonly toastCtrl = inject(ToastController);
  private readonly pdfDocumentosService = inject(PortalDocumentosPdfService);
  private readonly emisionDocumental = inject(DocumentosEmitidosService);
  private readonly themeService: ThemeService = inject(ThemeService);

  get esModoOscuro(): boolean {
    return this.themeService.oscuroActivo();
  }

  alternarTema(): void {
    this.themeService.alternar();
  }

  constructor() {}

  ngOnInit(): void {
    const sesionGuardada = sessionStorage.getItem('integra_portal_empleador');
    if (sesionGuardada) {
      try {
        const parsed = JSON.parse(sesionGuardada);
        if (typeof parsed?.token !== 'string' || !parsed.token.trim()
          || !Number.isInteger(parsed.empresa?.id) || parsed.empresa.id <= 0) {
          this.cerrarSesion();
          return;
        }
        this.cargandoLogin = true;
        this.restauracionSesion = this.cotizacionesService.obtenerSesionPortal().subscribe({
          next: (empresa) => {
            this.cargandoLogin = false;
            this.establecerSesion({ token: parsed.token, empresa }, false);
          },
          error: (err) => {
            this.cargandoLogin = false;
            this.cerrarSesion();
            if (err.status !== 401) {
              this.mostrarAlerta('No se pudo recuperar la sesión', 'Verifique la conexión e inicie sesión nuevamente.');
            }
          }
        });
      } catch {
        this.cerrarSesion();
      }
    }
  }

  // --- Autenticación Patronal ---

  mostrarDemo = false;
  cargandoDemos = false;
  mensajeDemos = '';
  cuentasDemo: { patronal: string; empresa: string; nit: string; contrasena?: string }[] = [];

  get ofreceAccesosDemo(): boolean {
    return !environment.production && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  }

  async alternarAccesosDemo(): Promise<void> {
    if (!this.ofreceAccesosDemo) return;
    this.mostrarDemo = !this.mostrarDemo;
    if (!this.mostrarDemo || this.cargandoDemos) return;

    this.cargandoDemos = true;
    this.mensajeDemos = '';
    try {
      const [compartidas, locales] = await Promise.all([
        firstValueFrom(this.cotizacionesService.listarAccesosDemo()).catch(() => []),
        this.cargarAccesosQa(),
      ]);
      const patronalesQa = new Set(locales.map(cuenta => cuenta.patronal));
      this.cuentasDemo = [...locales, ...compartidas.filter(cuenta => !patronalesQa.has(cuenta.patronal))];
      if (!this.cuentasDemo.length) this.mensajeDemos = 'No hay cuentas de demostración habilitadas en esta base local.';
    } finally {
      this.cargandoDemos = false;
    }
  }

  private async cargarAccesosQa() {
    try {
      const respuesta = await fetch('/portal-qa.local.json', { cache: 'no-store', redirect: 'error' });
      if (!respuesta.ok) return [];
      const accesos = await respuesta.json() as Record<string, unknown> | null;
      if (!accesos || typeof accesos !== 'object') return [];
      const cuentas: typeof this.cuentasDemo = [];
      for (const cuenta of environment.cuentasQaPortal) {
        const contrasena = accesos[cuenta.patronal];
        if (typeof contrasena === 'string' && contrasena.length >= 8) cuentas.push({ ...cuenta, contrasena });
      }
      return cuentas;
    } catch {
      return [];
    }
  }

  accesoRapidoDemo(patronal: string): void {
    if (!this.ofreceAccesosDemo || this.cargandoLogin) return;
    const cuenta = this.cuentasDemo.find(item => item.patronal === patronal);
    if (!cuenta) return;
    this.patronalInput = patronal;
    this.passwordInput = cuenta.contrasena ?? '';
    if (cuenta.contrasena) {
      this.ingresarConCredenciales();
      return;
    }
    this.cargandoLogin = true;
    this.cotizacionesService.iniciarAccesoDemo(patronal).subscribe({
      next: sesion => {
        this.cargandoLogin = false;
        this.establecerSesion(sesion);
      },
      error: () => {
        this.cargandoLogin = false;
        this.cuentasDemo = this.cuentasDemo.filter(item => item.patronal !== patronal);
        this.mensajeDemos = 'Este acceso de demostración ya no está disponible. Abra la lista nuevamente para actualizarla.';
      },
    });
  }

  ingresarConCredenciales(): void {
    if (this.cargandoLogin) return;

    if (!this.passwordInput) {
      this.mostrarAlerta('Contraseña requerida', 'Ingrese su contraseña patronal.');
      return;
    }
    const numeroPatronal = this.patronalInput.trim();
    if (!numeroPatronal) {
      this.mostrarAlerta('Dato Requerido', 'Por favor ingrese su Número Patronal CSC o NIT.');
      return;
    }

    this.cargandoLogin = true;
    this.cotizacionesService
      .autenticarPortal({
        numeroPatronal,
        contrasena: this.passwordInput
      })
      .subscribe({
        next: (res) => {
          this.cargandoLogin = false;
          this.establecerSesion(res);
        },
        error: () => {
          this.cargandoLogin = false;
          this.mostrarAlerta('No se pudo iniciar sesión', 'Verifique sus credenciales y que el acceso patronal esté habilitado.');
        }
      });
  }

  establecerSesion(data: { token: string; empresa: EmpresaPortal; debeCambiarPassword?: boolean; congelada?: boolean; congelamiento?: EmpresaPortal['congelamiento']; procesoCoactivo?: ProcesoCoactivoPortal | null }, avisar = true): void {
    this.tokenPortal = data.token;
    this.empresaActiva = data.empresa;
    this.sincronizarRepresentanteLegal();
    if (this.empresaActiva && data.debeCambiarPassword !== undefined) {
      this.empresaActiva.debeCambiarPassword = data.debeCambiarPassword;
    }
    if (this.empresaActiva && data.congelada !== undefined) {
      this.empresaActiva.congelada = data.congelada;
      this.empresaActiva.congelamiento = data.congelamiento ?? this.empresaActiva.congelamiento ?? null;
    }
    if (this.empresaActiva && data.procesoCoactivo !== undefined) {
      this.empresaActiva.procesoCoactivo = data.procesoCoactivo;
    }

    sessionStorage.setItem('integra_portal_empleador', JSON.stringify({
      token: this.tokenPortal,
      empresa: this.empresaActiva
    }));

    if (this.cuentaCongelada) {
      this.pantalla = 'dashboard';
      this.vistaDashboard = 'inicio';
      return;
    }

    if (this.empresaActiva?.debeCambiarPassword) {
      this.pantalla = 'cambio-password';
      this.passwordActual = this.passwordInput;
      this.passwordNuevo = '';
      this.passwordConfirmar = '';
      if (avisar) this.mostrarToast('Por seguridad, debe actualizar su contraseña inicial antes de ingresar.');
    } else if (this.procesoCoactivoActivo) {
      this.pantalla = 'dashboard';
      this.vistaDashboard = 'historial';
      this.modalProcesoCoactivoAbierto = true;
      this.cargarMisDeclaraciones();
      this.iniciarTiempoReal();
    } else {
      this.pantalla = 'dashboard';
      this.vistaDashboard = 'inicio';
      this.cargarMisDeclaraciones();
      this.cargarPeriodosSugeridos();
      this.iniciarTiempoReal();
      this.autogenerarPlanillaDigital();
      if (avisar) this.mostrarToast(`Bienvenido al Portal Patronal: ${this.empresaActiva?.razonSocial}`);
      this.programarGuia();
    }
  }

  private sincronizarRepresentanteLegal(): void {
    if (this.empresaActiva) {
      this.nombreRepresentanteLegal = this.empresaActiva.representanteLegal || this.empresaActiva.razonSocial || '';
      this.ciRepresentanteLegal = this.empresaActiva.ciRepresentante || '';
    }
  }

  cambiarContrasenaPatronal(): void {
    if (!this.passwordNuevo || this.passwordNuevo.length < 8) {
      this.mostrarAlerta('Contraseña Inválida', 'La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (this.passwordNuevo !== this.passwordConfirmar) {
      this.mostrarAlerta('Error de Confirmación', 'Las contraseñas no coinciden. Por favor verifique.');
      return;
    }

    this.cargandoCambioPassword = true;
    const empId = this.empresaActiva?.id;
    if (!empId) { this.cargandoCambioPassword = false; return; }

    this.cotizacionesService
      .cambiarPasswordPortal(empId, this.passwordActual, this.passwordNuevo)
      .subscribe({
        next: (res) => {
          this.cargandoCambioPassword = false;
          if (!res.token || !res.empresa || res.debeCambiarPassword !== false) {
            this.mostrarAlerta('Cambio no confirmado', 'El servidor no confirmó el cambio de contraseña. Inicie sesión nuevamente.');
            return;
          }
          this.tokenPortal = res.token;
          if (this.empresaActiva) {
            this.empresaActiva.debeCambiarPassword = false;
            this.empresaActiva.contextoEmpresa = res.empresa.contextoEmpresa;
          }
          sessionStorage.setItem('integra_portal_empleador', JSON.stringify({
            token: this.tokenPortal,
            empresa: this.empresaActiva
          }));
          this.pantalla = 'dashboard';
          this.vistaDashboard = 'inicio';
          this.cargarMisDeclaraciones();
          this.cargarPeriodosSugeridos();
          this.iniciarTiempoReal();
          this.autogenerarPlanillaDigital();
          this.mostrarToast('Contraseña actualizada correctamente. Bienvenido al tablero.');
          this.programarGuia();
        },
        error: () => {
          this.cargandoCambioPassword = false;
          this.mostrarAlerta('Contraseña no actualizada', 'Compruebe su contraseña actual y la conexión. No se ha habilitado el acceso.');
        }
      });
  }

  cerrarSesion(): void {
    this.cancelarGuia();
    this.convalidaciones = {};
    this.contextoRectificacion = null;
    this.pagadorAnteriorRectificacion = null;
    this.formularioBaseRectificacion = null;
    this.consultaPagador?.unsubscribe();
    this.pagadorHistorial = null;
    this.trabajadoresPagadorHistorial = [];
    this.nuevoPagador = null;
    this.trabajadoresPagador = [];
    this.canalPortal?.unsubscribe(); this.consultaHistorial?.unsubscribe(); this.misDeclaraciones = []; this.clavePresentacion = ''; this.conectadoPortal = false;
    this.consultaMora?.unsubscribe();
    this.consultaNomina?.unsubscribe();
    this.confirmacionPortal?.unsubscribe();
    this.consultaPeriodos?.unsubscribe();
    this.cerrarPrevisualizacionPdf();
    this.consultaDocumentosHistorial?.unsubscribe();
    this.documentoHistorialSeleccionado = null;
    this.habilitacionConvenio = null;
    this.senalConvenioPortal = null;
    this.avisoHabilitacionMostradoParaEmpresaId = null;
    clearTimeout(this.temporizadorMora);
    this.versionConsulta++;
    this.claveLiquidacion = '';
    this.liquidacionDisponible = false;
    this.previsualizacionMora = null;
    sessionStorage.removeItem('integra_portal_empleador');
    this.empresaActiva = null;
    this.tokenPortal = null;
    this.pantalla = 'login';
    this.eventoMenuSuperior = null;
    this.vistaDashboard = 'inicio';
    this.pasoActual = 1;
    this.diagnosticoPeriodos = null;
    this.cargandoPeriodos = false;
    this.mostrarTodosPeriodos = false;
    this.reiniciarDeclaracion();
    this.trabajadoresGrilla = [];
    this.recalcularEnVivo();
  }

  abrirVistaDashboard(vista: VistaPortal, borradorId: string | null = null): void {
    if (this.declarandoEnLinea || this.verificandoPeriodo) return;
    if (vista === 'validacion' && !this.esEmpresaPublica) {
      return;
    }
    if (vista === 'asistente' && this.procesoCoactivoActivo) {
      this.mostrarAvisoProcesoCoactivo();
      return;
    }
    this.vistaDashboard = vista;
    this.borradorValidacionId = borradorId;
    this.cerrarPrevisualizacionPdf();
    this.menuMovilAbierto = false;
    this.consultaDocumentosHistorial?.unsubscribe();
    this.botonDocumentosHistorial = undefined;
    this.documentoHistorialSeleccionado = null;
    if (vista === 'endeudamiento') {
      const lista = this.mesesEndeudamientoLista;
      if (lista.length > 0 && !this.periodoEndeudamientoActivo) {
        this.seleccionarMesEndeudamiento(lista[0]);
      }
      return;
    }
    if (vista === 'asistente') {
      if (this.empresaActiva && !this.diagnosticoPeriodos && !this.periodosSeleccionados.length) {
        this.cargarPeriodosSugeridos();
      } else if (!this.declaracionFinalizada && !this.trabajadoresGrilla.length && !this.cargandoAutogeneracion && !this.periodoEnEdicion?.borrador) {
        this.autogenerarPlanillaDigital();
      }
    }
    if (vista === 'historial' && this.empresaActiva) {
      this.cargarMisDeclaraciones();
      this.iniciarTiempoReal();
    }
  }

  volverALogin(): void {
    this.cerrarSesion();
    this.passwordInput = '';
    this.passwordActual = '';
    this.passwordNuevo = '';
    this.passwordConfirmar = '';
    this.cargandoCambioPassword = false;
  }

  irAPaso(paso: PasoPortal): void {
    if (this.declaracionFinalizada || this.declarandoEnLinea || this.verificandoPeriodo || paso === this.pasoActual) return;
    if (paso === 5) {
      if (this.revisionHabilitada) this.abrirRevision();
      return;
    }
    if (this.pasoActual === 5 && paso !== 1) {
      const periodo = this.periodoEnEdicion;
      if (periodo) this.corregirPeriodo(periodo, paso);
      return;
    }
    if (paso > this.pasoActual + 1 || (paso > 2 && this.cargandoAutogeneracion)) return;
    if (paso === 1) {
      this.guardarEdicionActual();
      this.mostrarPaso(1);
      return;
    }
    if (paso === 2 && this.pasoActual === 1) {
      if (this.seleccionVacia) return;
      if (!this.periodosSeleccionados.length) {
        this.periodosSeleccionados = [{ gestion: this.gestion, mes: this.mes }];
      }
      const pendiente = this.periodosSeleccionados.find(p => !p.revision);
      if (!pendiente) {
        this.abrirRevision();
        return;
      }
      if (!this.esPeriodoActivo(pendiente)) this.abrirPeriodo(pendiente);
    }
    if (paso > 1 && !this.esPeriodoActualDeclarable()) {
      const msg =
        this.diagnosticoPeriodos?.sinPendientes
          ? 'Su empresa se encuentra al día hasta el período actual. No tiene declaraciones pendientes.'
          : this.periodoSeleccionadoInfo()?.motivoBloqueo || 'Seleccione el período habilitado por correlatividad antes de continuar.';
      this.mostrarAlerta('Período no habilitado', msg);
      return;
    }
    if (paso === 2 && this.esEmpresaPublica && this.convalidacionActual?.estado !== 'VALIDADA') {
      this.autogenerarPlanillaDigital();
      return;
    }
    if (paso === 2 && !this.trabajadoresGrilla.length && !this.cargandoAutogeneracion && !this.periodoEnEdicion?.borrador) {
      this.autogenerarPlanillaDigital();
    }
    if (paso === 3) {
      this.recalcularEnVivo();
      if (this.trabajadoresGrilla.length === 0) {
        this.mostrarAlerta('Nómina Vacía', 'Debe agregar al menos un dependiente antes de continuar a la liquidación.');
        return;
      }
      this.inicializarHojaMora();
    }
    if (paso === 4) {
      this.recalcularEnVivo();
      this.recalcularHojaMora();
      if (!this.liquidacionDisponible) {
        this.mostrarAlerta('Liquidación pendiente', 'Espere la verificación de las UFV oficiales en el paso 3.');
        return;
      }
      if (this.trabajadoresGrilla.length === 0) {
        this.mostrarAlerta('Nómina Vacía', 'Debe contar con trabajadores en la nómina para emitir el formulario FORM. COT. 01.');
        return;
      }
    }
    this.mostrarPaso(paso);
  }

  private mostrarPaso(paso: PasoPortal): void {
    this.pasoActual = paso;
    if (paso !== 3) {
      void this.contenido?.scrollToTop(0);
      return;
    }
    requestAnimationFrame(() => {
      if (this.pasoActual !== 3 || this.vistaDashboard !== 'asistente') return;
      const titulo = this.tituloLiquidacionMora?.nativeElement;
      if (!titulo) return;
      const progreso = titulo.closest('.wizard-container')?.querySelector<HTMLElement>('.periodos-progreso.edicion-activa');
      const alto = progreso && getComputedStyle(progreso).position === 'sticky' ? progreso.offsetHeight : 0;
      titulo.style.setProperty('--liquidacion-alto-progreso', `${alto}px`);
      titulo.focus({ preventScroll: true });
      titulo.scrollIntoView({ block: 'start' });
    });
  }

  onPeriodoChange(): void {
    if (this.empresaActiva) {
      this.autogenerarPlanillaDigital();
      this.inicializarHojaMora();
    }
  }

  private capturarPeriodo() {
    return {
      trabajadoresGrilla: this.trabajadoresGrilla.map(t => ({ ...t })),
      versionPortal: this.versionPortal,
      codigoTramitePreliminar: this.codigoTramitePreliminar,
      origenAutogeneracion: this.origenAutogeneracion,
      descripcionOrigen: this.descripcionOrigen,
      fechaPagoMora: this.fechaPagoMora,
      regionalMora: this.regionalMora,
      tipoTramiteCot01: this.tipoTramiteCot01,
      formCot02Nro: this.formCot02Nro,
      formCot03Nro: this.formCot03Nro,
      formularioInspeccion: this.formularioInspeccion,
      empresaEmail: this.empresaEmail,
      empresaTelefono: this.empresaTelefono,
      empresaZona: this.empresaZona,
      empresaCalle: this.empresaCalle,
      empresaNro: this.empresaNro,
      nombreRepresentanteLegal: this.nombreRepresentanteLegal,
      ciRepresentanteLegal: this.ciRepresentanteLegal,
    };
  }

  private guardarEdicionActual(): void {
    const periodo = this.periodoEnEdicion;
    if (periodo && !this.cargandoAutogeneracion) periodo.borrador = this.capturarPeriodo();
  }

  private abrirPeriodo(periodo: PeriodoEnPreparacion): void {
    this.consultaNomina?.unsubscribe();
    this.consultaMora?.unsubscribe();
    clearTimeout(this.temporizadorMora);
    this.versionConsulta++;
    this.claveLiquidacion = '';
    this.cargandoAutogeneracion = false;
    this.cargandoUfv = false;
    this.errorUfv = '';
    this.previsualizacionMora = null;
    this.liquidacionDisponible = false;
    this.gestion = periodo.gestion;
    this.mes = periodo.mes;
    this.codigoTramiteCut = '';
    if (periodo.borrador) {
      Object.assign(this, { ...periodo.borrador, trabajadoresGrilla: periodo.borrador.trabajadoresGrilla.map(t => ({ ...t })) });
      this.inicializarHojaMora();
      this.recalcularEnVivo();
      return;
    }
    this.trabajadoresGrilla = [];
    this.versionPortal = 0;
    this.codigoTramitePreliminar = '';
    this.fechaPagoMora = '';
    this.tipoTramiteCot01 = 'REGULAR';
    this.formCot02Nro = this.formCot03Nro = this.formularioInspeccion = '';
    this.regionalMora = 'REGIONAL LA PAZ';
    this.empresaEmail = this.empresaActiva?.email || '';
    this.empresaTelefono = this.empresaActiva?.telefono || '';
    this.empresaZona = this.empresaCalle = this.empresaNro = '';
    this.sincronizarRepresentanteLegal();
    if (this.formularioBaseRectificacion && this.contextoRectificacion?.gestion === periodo.gestion && this.contextoRectificacion?.mes === periodo.mes) {
      const f = this.formularioBaseRectificacion;
      if (f['regionalMora']) this.regionalMora = f['regionalMora'];
      if (f['tipoTramiteCot01']) this.tipoTramiteCot01 = f['tipoTramiteCot01'];
      if (f['formCot02Nro']) this.formCot02Nro = f['formCot02Nro'];
      if (f['formCot03Nro']) this.formCot03Nro = f['formCot03Nro'];
      if (f['formularioInspeccion']) this.formularioInspeccion = f['formularioInspeccion'];
      if (f['empresaContacto']) {
        this.empresaEmail = f['empresaContacto'].email || this.empresaEmail;
        this.empresaTelefono = f['empresaContacto'].telefono || this.empresaTelefono;
        this.empresaZona = f['empresaContacto'].zona || this.empresaZona;
        this.empresaCalle = f['empresaContacto'].calle || this.empresaCalle;
        this.empresaNro = f['empresaContacto'].nro || this.empresaNro;
      }
    }
    this.recalcularEnVivo();
    this.onPeriodoChange();
  }

  private invalidarConformidad(): void {
    this.conformidad = false;
    this.clavePresentacion = '';
    this.errorPresentacion = '';
    this.cerrarPrevisualizacionPdf();
  }

  private reiniciarDeclaracion(): void {
    this.pagadorPresentacion = null;
    this.trabajadoresPagador = [];
    this.invalidarConformidad();
    this.periodosSeleccionados = [];
    this.documentosRevision = [];
    this.liquidacionConjunta = null;
    this.declaracionFinalizada = null;
    this.verificandoPeriodo = false;
    this.declarandoEnLinea = false;
    this.errorVerificacion = '';
    this.codigoTramiteCut = '';
    this.pasoActual = 1;
  }

  corregirPeriodo(periodo: PeriodoEnPreparacion, paso: 2 | 3 | 4 = 2): void {
    if (this.pasoActual !== 5 || this.declaracionFinalizada || this.declarandoEnLinea) return;
    periodo.revision = undefined;
    this.invalidarConformidad();
    this.abrirPeriodo(periodo);
    this.mostrarPaso(paso === 4 ? 3 : paso);
  }

  cargarPeriodosSugeridos(preservarPeriodoEnPantalla = false): void {
    if (!this.empresaActiva) return;
    if (!this.cotizacionesService.obtenerPeriodosSugeridosPortal) {
      if (!preservarPeriodoEnPantalla) this.autogenerarPlanillaDigital();
      return;
    }

    this.cargandoPeriodos = true;
    this.consultaPeriodos?.unsubscribe();
    this.consultaPeriodos = this.cotizacionesService.obtenerPeriodosSugeridosPortal(this.empresaActiva.id).subscribe({
      next: (diag) => {
        this.cargandoPeriodos = false;
        this.diagnosticoPeriodos = diag;
        this.mostrarTodosPeriodos = false;
        if (preservarPeriodoEnPantalla) return;
        if (diag?.periodoSugerido) {
          this.periodosSeleccionados = [{ gestion: diag.periodoSugerido.gestion, mes: diag.periodoSugerido.mes }];
          this.abrirPeriodo(this.periodosSeleccionados[0]);
        } else if (diag?.mesActualCivil) {
          this.gestion = diag.mesActualCivil.gestion;
          this.mes = diag.mesActualCivil.mes;
          this.autogenerarPlanillaDigital();
        }
      },
      error: () => {
        this.cargandoPeriodos = false;
        this.diagnosticoPeriodos = null;
        if (!preservarPeriodoEnPantalla) this.autogenerarPlanillaDigital();
      }
    });
  }

  get periodosVisiblesSelector(): PeriodoSugeridoPortal[] {
    const lista = this.diagnosticoPeriodos?.periodos || [];
    if (this.mostrarTodosPeriodos || lista.length <= 6) {
      return lista;
    }
    return lista.filter((p, i) => i < 6 || p.esSugerido || this.estaSeleccionado(p));
  }

  periodoSeleccionadoInfo(): PeriodoSugeridoPortal | null {
    return (
      this.diagnosticoPeriodos?.periodos.find((p) => p.gestion === this.gestion && p.mes === this.mes) || null
    );
  }

  esPeriodoActualDeclarable(): boolean {
    if (!this.diagnosticoPeriodos) return true;
    if (this.diagnosticoPeriodos.sinPendientes) return false;
    const info = this.periodoSeleccionadoInfo();
    return info ? this.puedeSeleccionarPeriodo(info) : false;
  }

  get seleccionVacia(): boolean {
    return !!this.diagnosticoPeriodos && !this.periodosSeleccionados.length;
  }

  private esPeriodoActivo(p: { gestion: number; mes: number }): boolean {
    return p.gestion === this.gestion && p.mes === this.mes;
  }

  get periodoEnEdicion(): PeriodoEnPreparacion | undefined {
    return this.periodosSeleccionados.find(p => this.esPeriodoActivo(p));
  }

  get periodosCompletados(): number {
    return this.periodosSeleccionados.filter(p => !!p.revision).length;
  }

  get revisionHabilitada(): boolean {
    return !!this.periodosSeleccionados.length && this.periodosCompletados === this.periodosSeleccionados.length;
  }

  private get periodosVerificados(): PeriodoVerificado[] {
    return this.periodosSeleccionados.filter((p): p is PeriodoVerificado => !!p.revision);
  }

  get indicePeriodoActivo(): number {
    return this.periodosSeleccionados.findIndex(p => this.esPeriodoActivo(p)) + 1;
  }

  estadoPeriodoSeleccionado(p: PeriodoEnPreparacion): string {
    if (this.declaracionFinalizada) return 'Presentado';
    if (p.revision) return 'Completado';
    return this.esPeriodoActivo(p) && this.pasoActual > 1 ? 'En proceso' : 'Pendiente';
  }

  estaSeleccionado(p: { gestion: number; mes: number }): boolean {
    return this.periodosSeleccionados.some(item => item.gestion === p.gestion && item.mes === p.mes);
  }

  private esPeriodoPendiente(p: PeriodoSugeridoPortal): boolean {
    return ['EN_MORA', 'PENDIENTE', 'EN_CURSO'].includes(p.estadoPeriodo);
  }

  puedeSeleccionarPeriodo(item: PeriodoSugeridoPortal): boolean {
    const diag = this.diagnosticoPeriodos;
    if (item.habilitado) return true;
    if (!diag || diag.tieneRechazos || !this.esPeriodoPendiente(item)) return false;
    const indice = item.gestion * 12 + item.mes;
    return !diag.periodos.some(p => p.gestion * 12 + p.mes < indice && this.esPeriodoPendiente(p) && !this.estaSeleccionado(p));
  }

  seleccionarPeriodoGuiado(item: PeriodoSugeridoPortal): void {
    if (this.procesoCoactivoActivo) {
      this.mostrarAvisoProcesoCoactivo();
      return;
    }
    if (this.pasoActual !== 1 || this.declarandoEnLinea || this.verificandoPeriodo) return;
    if (this.contextoRectificacion && (item.gestion !== this.contextoRectificacion.gestion || item.mes !== this.contextoRectificacion.mes)) {
      this.mostrarAlerta(
        'Período en rectificación',
        `Se encuentra rectificando el período ${this.nombreMes(this.contextoRectificacion.mes)} ${this.contextoRectificacion.gestion}. Complete esta presentación antes de seleccionar otro período.`
      );
      return;
    }
    if (this.contextoRectificacion && this.estaSeleccionado(item)) {
      return;
    }
    const seleccionado = this.estaSeleccionado(item);
    if (!seleccionado && !this.puedeSeleccionarPeriodo(item)) {
      this.mostrarAlerta('Período bloqueado', item.motivoBloqueo || 'Por correlatividad, debe regularizar primero el período sugerido.');
      return;
    }
    this.guardarEdicionActual();
    this.invalidarConformidad();
    if (seleccionado) {
      this.periodosSeleccionados = this.periodosSeleccionados.filter(p => p.gestion !== item.gestion || p.mes !== item.mes);
      const disponibles = this.diagnosticoPeriodos?.periodos.filter(p => this.puedeSeleccionarPeriodo(p));
      if (disponibles) {
        this.periodosSeleccionados = this.periodosSeleccionados.filter(p => disponibles.some(d => d.gestion === p.gestion && d.mes === p.mes));
      }
    } else {
      this.periodosSeleccionados = [...this.periodosSeleccionados, { gestion: item.gestion, mes: item.mes }]
        .sort((a, b) => a.gestion - b.gestion || a.mes - b.mes);
    }
    const siguiente = this.periodosSeleccionados.find(p => !p.revision) ?? this.periodosSeleccionados[0];
    if (siguiente && !this.esPeriodoActivo(siguiente)) this.abrirPeriodo(siguiente);
  }

  corregirDeclaracionDesdeHistorial(dec: any): void {
    if (this.procesoCoactivoActivo) {
      this.mostrarAvisoProcesoCoactivo();
      return;
    }
    const gestionObj = Number(dec.periodoGestion ?? dec.pls_periodo_gestion);
    const mesObj = Number(dec.periodoMes ?? dec.pls_periodo_mes);
    if (!gestionObj || !mesObj) return;
    const estadoDec = String(dec.estado ?? dec.pls_estado ?? '').toUpperCase();
    delete this.convalidaciones[`${gestionObj}-${String(mesObj).padStart(2, '0')}`];
    this.vistaDashboard = 'asistente';
    this.menuMovilAbierto = false;
    this.reiniciarDeclaracion();
    if (estadoDec === 'RECHAZADA' || estadoDec === 'OBSERVADA') {
      this.contextoRectificacion = {
        gestion: gestionObj,
        mes: mesObj,
        estado: estadoDec,
        codigoAnterior: dec.codigoTramite || null,
        motivo: dec.decision?.motivo || dec.motivoRechazo || null,
        fechaDecision: dec.decision?.fecha || null,
      };
      this.pagadorAnteriorRectificacion = dec.representantePagador || null;
      this.formularioBaseRectificacion = dec.portalDatos?.formulario || null;
    } else {
      this.contextoRectificacion = null;
      this.pagadorAnteriorRectificacion = null;
      this.formularioBaseRectificacion = null;
    }
    if (!this.diagnosticoPeriodos) {
      this.cargarPeriodosSugeridos(true);
    }
    const periodo = { gestion: gestionObj, mes: mesObj };
    this.periodosSeleccionados = [periodo];
    this.abrirPeriodo(periodo);
  }

  etiquetaEstadoPeriodo(estado: string): string {
    switch (String(estado || '').toUpperCase()) {
      case 'SALDO_PENDIENTE':
        return 'APROBADA · SALDO PENDIENTE';
      case 'EN_MORA':
        return 'EN MORA';
      case 'OBSERVADA':
        return 'OBSERVADA';
      case 'RECHAZADA':
        return 'RECHAZADA';
      case 'PENDIENTE':
        return 'PENDIENTE (EN PLAZO)';
      case 'EN_CURSO':
        return 'PERÍODO EN CURSO';
      case 'BORRADOR':
        return 'BORRADOR';
      case 'PRESENTADA':
        return 'PRESENTADA (EN REVISIÓN)';
      case 'APROBADA':
      case 'VIGENTE':
        return 'APROBADA / AL DÍA';
      default:
        return estado;
    }
  }

  // --- Paso 1: Sincronización con Módulo de Afiliaciones ---

  autogenerarPlanillaDigital(): void {
    if (!this.empresaActiva) return;

    this.cargandoAutogeneracion = true;
    this.consultaNomina?.unsubscribe();
    this.consultaNomina = this.cotizacionesService
      .autogenerarPlanillaPortal(this.empresaActiva.id, this.gestion, this.mes)
      .pipe(catchError(err => {
        if (!this.esEmpresaPublica) throw err;
        return of({
          trabajadores: [],
          versionPortal: 0,
          origenDatos: 'PLANILLA_CONVALIDADA',
          descripcionOrigen: err?.error?.error?.message || '',
        });
      }))
      .pipe(switchMap(data => this.esEmpresaPublica
        ? this.validacionPlanillas.periodo(this.periodoValidacion).pipe(map(ficha => {
          this.convalidaciones[this.periodoValidacion] = ficha;
          return {
            ...data,
            trabajadores: ficha.trabajadores || [],
            origenDatos: 'PLANILLA_CONVALIDADA',
            descripcionOrigen: (data as any).descripcionOrigen || ficha.mensaje || 'Planilla salarial convalidada contra Afiliaciones.',
          };
        })) : of(data)))
      .subscribe({
        next: (data) => {
          this.cargandoAutogeneracion = false;
          this.versionPortal = data.versionPortal || 0;
          if (data.codigoTramitePreliminar) {
            this.codigoTramitePreliminar = String(data.codigoTramitePreliminar);
          }
          if (this.empresaActiva && data.empresa?.tipoEmpleador) {
            this.empresaActiva.tipoEmpleador = data.empresa.tipoEmpleador;
          }
          this.origenAutogeneracion = data.origenDatos || 'PADRON_AFILIADOS';
          this.descripcionOrigen = data.descripcionOrigen || 'Nómina autorrellenada desde el Módulo de Afiliaciones de INTEGRA.';
          this.trabajadoresGrilla = (data.trabajadores || []).map((t: any, idx: number) => ({
            ...t,
            nro: idx + 1,
            paisNacionalidad: t.paisNacionalidad || '',
            fechaNacimiento: t.fechaNacimiento || '',
            sexo: t.sexo || '',
            fechaIngreso: t.fechaIngreso || '',
            horasDia: Number(t.horasDia) || 8,
            tipoPersonal: t.tipoPersonal || 'PERMANENTE',
            haberBasico: Number(t.haberBasico) || 0,
            bonoAntiguedad: Number(t.bonoAntiguedad) || 0,
            bonoProduccion: Number(t.bonoProduccion) || 0,
            subsidioFrontera: Number(t.subsidioFrontera) || 0,
            trabajoExtraordinario: Number(t.trabajoExtraordinario) || 0,
            pagoDominical: Number(t.pagoDominical) || 0,
            otrosBonos: Number(t.otrosBonos) || 0,
            diasPagados: Number(t.diasPagados) || 30,
            rcIva: Number(t.rcIva) || 0,
            otrosDescuentos: Number(t.otrosDescuentos) || 0,
            firma: t.firma || '',
          }));
          this.recalcularEnVivo();
        },
        error: () => {
          this.cargandoAutogeneracion = false;
          this.trabajadoresGrilla = []; this.descripcionOrigen = 'No se pudo consultar la nómina real. Reintente cuando se restablezca la conexión.';
        }
      });
  }


  // --- Paso 2 y 3: Grilla MinTrabajo, Subtabla SMN y Hoja de Mora D.S. 25714 ---

  /**
   * Calcula la fecha de obligación formal: último día calendario del mes siguiente,
   * sin importar si cae sábado, domingo o feriado. La mora empieza el día 1 del mes subsiguiente.
   */
  calcularUltimoDiaMesSiguiente(gestion: number, mes: number): string {
    const sigMes = mes === 12 ? 1 : mes + 1;
    const sigGestion = mes === 12 ? gestion + 1 : gestion;
    const d = new Date(sigGestion, sigMes, 0);

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  calcularUltimoDiaHabil(gestion: number, mes: number): string {
    return this.calcularUltimoDiaMesSiguiente(gestion, mes);
  }

  inicializarHojaMora(): void {
    // 1. Fecha formal de obligación (último día calendario del mes siguiente)
    this.fechaObligacionFormalMora = this.calcularUltimoDiaMesSiguiente(this.gestion, this.mes);

    // 2. Fecha de pago: por defecto hoy si no se ha fijado o si es anterior a hoy
    if (!this.fechaPagoMora || this.fechaPagoMora < this.fechaMinimaPago) {
      this.fechaPagoMora = this.fechaMinimaPago;
    }

    // 3. Día anterior a la fecha de pago
    this.actualizarFechaAnteriorPago();

    // 5. La base de la última planilla presentada anterior (o Bs 0,00 si no existe) la calcula el servidor
    if (!this.previsualizacionMora?.resultado) {
      this.salarioCotizableUltimaPlanilla = 0;
      this.cotizacionUltimaPlanilla = 0;
      this.cotizacionUltimaActualizada = 0;
    }

    this.recalcularHojaMora();
  }

  actualizarFechaAnteriorPago(): void {
    if (!this.fechaPagoMora) {
      this.fechaAnteriorPagoMora = '';
      return;
    }
    const parts = this.fechaPagoMora.split('-');
    if (parts.length === 3) {
      const dPago = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      const dAnt = new Date(dPago);
      dAnt.setDate(dAnt.getDate() - 1);
      const ayyyy = dAnt.getFullYear();
      const amm = String(dAnt.getMonth() + 1).padStart(2, '0');
      const add = String(dAnt.getDate()).padStart(2, '0');
      this.fechaAnteriorPagoMora = `${ayyyy}-${amm}-${add}`;
    }
  }

  get fechaMinimaPago(): string {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  onFechaPagoMoraChange(fecha = this.fechaPagoMora): void {
    const minima = this.fechaMinimaPago;
    if (!fecha || fecha < minima) {
      this.fechaPagoMora = minima;
      if (fecha && fecha < minima) {
        this.mostrarAlerta('Fecha no válida', 'La fecha de pago no puede ser anterior al día actual. Se ajustó a la fecha de hoy.');
      }
    } else {
      this.fechaPagoMora = fecha;
    }
    this.actualizarFechaAnteriorPago();
    this.recalcularHojaMora();
  }

  actualizarUfvsDesdeBcb(): void {
    this.claveLiquidacion = '';
    this.recalcularHojaMora();
  }

  private parametrosLiquidacion(): object {
    return {
      gestion: this.gestion, mes: this.mes, fechaPago: this.fechaPagoMora,
      trabajadores: this.trabajadoresGrilla
    };
  }

  recalcularHojaMora(): void {
    if (!this.fechaObligacionFormalMora || !this.fechaPagoMora || !this.trabajadoresGrilla.length) {
      this.consultaMora?.unsubscribe();
      clearTimeout(this.temporizadorMora);
      this.versionConsulta++;
      this.claveLiquidacion = '';
      this.cargandoUfv = false;
      this.previsualizacionMora = null;
      this.liquidacionDisponible = false;
      this.errorUfv = '';
      return;
    }
    this.actualizarFechaAnteriorPago();
    const fOblig = new Date(this.fechaObligacionFormalMora + 'T00:00:00');
    this.diasRetrasoMora = Math.max(0, Math.floor((Date.parse(this.fechaPagoMora) - Date.parse(this.fechaObligacionFormalMora)) / 86400000));
    this.diasMora = this.diasRetrasoMora;
    this.esPeriodoEnMora = this.diasRetrasoMora > 0;
    this.fechaLimitePresentacion = fOblig;
    const payload = this.parametrosLiquidacion();
    const clave = JSON.stringify(payload);
    if (clave === this.claveLiquidacion) return;
    this.claveLiquidacion = clave;
    const version = ++this.versionConsulta;
    this.consultaMora?.unsubscribe();
    clearTimeout(this.temporizadorMora);
    this.liquidacionDisponible = false;
    this.cargandoUfv = true;
    this.errorUfv = '';
    this.previsualizacionMora = null;
    this.ufvFechaObligacion = null;
    this.ufvFechaAnteriorPago = null;
    // Los resultados anteriores no se presentan como vigentes mientras cambia la consulta.
    this.temporizadorMora = setTimeout(() => {
      this.consultaMora = this.cotizacionesService.previsualizarLiquidacionPortal(payload).subscribe({
        next: datos => {
          if (version !== this.versionConsulta) return;
          this.cargandoUfv = false;
          this.previsualizacionMora = datos;
          if (datos.parametrosInstitucionales) {
            this.tasaInteresAnualMora = datos.parametrosInstitucionales.tasaInteresAnualMora;
            this.salarioCotizableUltimaPlanilla = datos.parametrosInstitucionales.salarioCotizableUltimaPlanilla;
            if (datos.parametrosInstitucionales.cotizacionUltimaPlanilla !== undefined) {
              this.cotizacionUltimaPlanilla = datos.parametrosInstitucionales.cotizacionUltimaPlanilla;
            }
            this.gastosJudicialesMora = datos.parametrosInstitucionales.gastosJudicialesMora;
          }
          if (datos.fechaObligacionFormal) {
            this.fechaObligacionFormalMora = datos.fechaObligacionFormal;
            this.fechaLimitePresentacion = new Date(datos.fechaObligacionFormal + 'T00:00:00');
          }
          this.ufvFechaObligacion = datos.ufvObligacion?.valor ?? null;
          this.ufvFechaAnteriorPago = datos.ufvPago?.valor ?? null;
          this.fechaAnteriorPagoMora = datos.fechaAnteriorPago;
          this.errorUfv = datos.mensaje;
          this.liquidacionDisponible = !!datos.resultado;
          if (datos.resultado) this.aplicarResultadoMora(datos.resultado);
        },
        error: err => {
          if (version !== this.versionConsulta) return;
          this.cargandoUfv = false;
          this.claveLiquidacion = '';
          this.errorUfv = err.error?.error?.message || 'No se pudo verificar la liquidación con el servidor. Reintente la consulta.';
        }
      });
    }, 250);
  }

  private aplicarResultadoMora(resultado: ResultadoMoraPortal): void {
    this.diasRetrasoMora = resultado.diasRetrasoMora;
    this.diasMora = resultado.diasRetrasoMora;
    this.esPeriodoEnMora = resultado.esPeriodoEnMora;
    this.factorUfvMora = resultado.factorUfvMora;
    this.aporteBaseMora = resultado.aporteBaseMora;
    this.aporteActualizadoMora = resultado.aporteActualizadoMora;
    this.actualizacionMora = resultado.actualizacionMora;
    this.interesMora = resultado.interesMora;
    this.multa10InteresMora = resultado.multa10InteresMora;
    this.cotizacionUltimaPlanilla = resultado.cotizacionUltimaPlanilla;
    this.cotizacionUltimaActualizada = resultado.cotizacionUltimaActualizada;
    this.multa1PorcientoPlazoMora = resultado.multa1PorcientoPlazoMora;
    this.totalRecargosMora = resultado.totalRecargosMora;
    this.totalLiquidacionMora = resultado.totalLiquidacionMora;

    // Sincronizar inmediatamente con Sección D de FORM. COT. 01
    this.seccionD = {
      actualizacionUfv: { cod: '09', importe: this.actualizacionMora },
      intereses: { cod: '10', importe: this.interesMora },
      multaInteres10: { cod: '11', importe: this.multa10InteresMora },
      multaPresentacionTardia: { cod: '12', importe: this.multa1PorcientoPlazoMora },
      totalRecargos: { cod: '13', importe: this.totalRecargosMora },
    };

    this.importeTotalACancelar = this.totalLiquidacionMora;
    this.importeTotalEnLetras = numeroALetras(this.importeTotalACancelar);
  }

  private readonly formatoMonedaBo = new Intl.NumberFormat('es-BO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  totalBonosTrabajador(s: TrabajadorGrilla): number {
    if (s.totalBonos !== undefined && Number.isFinite(Number(s.totalBonos))) {
      return Number(Number(s.totalBonos).toFixed(2));
    }
    return Number(Math.max(0, (Number(s.totalGanado) || 0) - (Number(s.haberBasico) || 0)).toFixed(2));
  }

  aporteBonos10Trabajador(s: TrabajadorGrilla): number {
    if (s.aporteBonos10 !== undefined && Number.isFinite(Number(s.aporteBonos10))) {
      return Number(Number(s.aporteBonos10).toFixed(2));
    }
    if (s.tipoPersonal === 'RENTISTA') return 0;
    return Number((this.totalBonosTrabajador(s) * 0.10).toFixed(2));
  }

  tooltipDesgloseSmn(s: TrabajadorGrilla): string {
    const hb10 = Number(((Number(s.haberBasico) || 0) * 0.10).toFixed(2));
    const bonos10 = this.aporteBonos10Trabajador(s);
    const niv10 = Number((Number(s.aporteDiferencia10) || 0).toFixed(2));
    const total = Number((Number(s.aporteTotalTrabajador) || 0).toFixed(2));
    return `10% HB (Bs ${this.formatoMonedaBo.format(hb10)}) + 10% Bonos (Bs ${this.formatoMonedaBo.format(bonos10)}) + 10% Nivelación (Bs ${this.formatoMonedaBo.format(niv10)}) = Bs ${this.formatoMonedaBo.format(total)}`;
  }

  get totalHaberBasicoBajoSmn(): number {
    return Number(this.trabajadoresBajoSmnLista.reduce((acc, s) => acc + (Number(s.haberBasico) || 0), 0).toFixed(2));
  }

  get totalBonosBajoSmn(): number {
    return Number(this.trabajadoresBajoSmnLista.reduce((acc, s) => acc + this.totalBonosTrabajador(s), 0).toFixed(2));
  }

  get totalGanadoBajoSmn(): number {
    return Number(this.trabajadoresBajoSmnLista.reduce((acc, s) => acc + (Number(s.totalGanado) || 0), 0).toFixed(2));
  }

  get totalAporteBonos10BajoSmn(): number {
    return Number(this.trabajadoresBajoSmnLista.reduce((acc, s) => acc + this.aporteBonos10Trabajador(s), 0).toFixed(2));
  }

  get totalAporteEfectivoBajoSmn(): number {
    return Number(this.trabajadoresBajoSmnLista.reduce((acc, s) => acc + (Number(s.aporteTotalTrabajador) || 0), 0).toFixed(2));
  }

  recalcularEnVivo(): void {
    let totHaber = 0;
    let totBonoAnt = 0;
    let totBonoProd = 0;
    let totSubFron = 0;
    let totTrabExt = 0;
    let totPagoDom = 0;
    let totOtrosBon = 0;
    let totGanado = 0;
    let totAporteGral10 = 0;
    let totDiferenciaSmn = 0;
    let totAporteDif10 = 0;
    let totAfp = 0;
    let totRcIva = 0;
    let totOtrosDesc = 0;
    let totDescGlobal = 0;
    let totLiq = 0;
    this.trabajadoresBajoSmnLista = [];

    let nroPerm = 0, totPerm = 0, apPerm = 0;
    let nroEvent = 0, totEvent = 0, apEvent = 0;
    let nroRent = 0, totRent = 0, apRent = 0;

    this.trabajadoresGrilla.forEach((t, idx) => {
      t.nro = idx + 1;
      t.paisNacionalidad = t.paisNacionalidad || 'Bolivia';
      t.tipoPersonal = t.tipoPersonal || 'PERMANENTE';

      const hb = Number(t.haberBasico) || 0;
      const bAnt = Number(t.bonoAntiguedad) || 0;
      const bProd = Number(t.bonoProduccion) || 0;
      const sFron = Number(t.subsidioFrontera) || 0;
      const tExt = Number(t.trabajoExtraordinario) || 0;
      const pDom = Number(t.pagoDominical) || 0;
      const oBon = Number(t.otrosBonos) || 0;

      // 1. Total Bonos (suma 2 a 7) y Total Ganado (suma de componentes 1 a 7)
      const totBonos = Number((bAnt + bProd + sFron + tExt + pDom + oBon).toFixed(2));
      const tg = Number((hb + totBonos).toFixed(2));
      t.totalBonos = totBonos;
      t.totalGanado = tg;

      // Descuentos de Ley (para SIGEP convalidada respeta AFP origen; caso contrario 12.71%)
      // El aporte CSC 10% sobre Total Ganado y Nivelación SMN no deducen descuentos de ley.
      const afp = t.origenSigep && t.afp !== undefined && t.afp !== null && Number.isFinite(Number(t.afp))
        ? Number(Number(t.afp).toFixed(2))
        : Number((tg * 0.1271).toFixed(2));
      t.afp = afp;
      const rc = Number(t.rcIva) || 0;
      const otros = Number(t.otrosDescuentos) || 0;
      const totDesc = Number((afp + rc + otros).toFixed(2));
      t.totalDescuentos = totDesc;
      t.liquidoPagable = Number(Math.max(0, tg - totDesc).toFixed(2));

      // 2. Aporte según Tipo de Personal (10% Permanentes/Eventuales, 3% Rentistas)
      let apBase = 0;
      if (t.tipoPersonal === 'RENTISTA') {
        apBase = Number((tg * 0.03).toFixed(2));
        nroRent++;
        totRent += tg;
        apRent += apBase;
      } else if (t.tipoPersonal === 'EVENTUAL') {
        apBase = Number((tg * 0.10).toFixed(2));
        nroEvent++;
        totEvent += tg;
        apEvent += apBase;
      } else {
        // PERMANENTE
        apBase = Number((tg * 0.10).toFixed(2));
        nroPerm++;
        totPerm += tg;
        apPerm += apBase;
      }
      t.aporteGeneral10 = apBase;
      t.aporteHaberBasico10 = t.tipoPersonal === 'RENTISTA'
        ? Number((hb * 0.03).toFixed(2))
        : Number((hb * 0.10).toFixed(2));
      t.aporteBonos10 = t.tipoPersonal === 'RENTISTA'
        ? 0
        : Number((totBonos * 0.10).toFixed(2));

      // 3. Regla SMN (3.300 Bs) y Nivelación sobre Haber Básico (R.A. ASUSS 035/2026)
      if (hb < this.SMN_VIGENTE && t.tipoPersonal !== 'RENTISTA') {
        t.esMenorSmn = true;
        const dif = Number(Math.max(0, this.SMN_VIGENTE - hb).toFixed(2));
        const apDif = Number((dif * 0.10).toFixed(2));
        t.diferenciaSmn = dif;
        t.aporteDiferencia10 = apDif;
        t.aporteTotalTrabajador = Number((apBase + apDif).toFixed(2));
        t.condicionLegal = 'Aplica Art. 7 (HB < SMN 3.300 Bs)';
        this.trabajadoresBajoSmnLista.push(t);

        totDiferenciaSmn += dif;
        totAporteDif10 += apDif;
      } else {
        t.esMenorSmn = false;
        t.diferenciaSmn = 0;
        t.aporteDiferencia10 = 0;
        t.aporteTotalTrabajador = apBase;
        t.condicionLegal = '>= SMN (Normal)';
      }

      totHaber += hb;
      totBonoAnt += bAnt;
      totBonoProd += bProd;
      totSubFron += sFron;
      totTrabExt += tExt;
      totPagoDom += pDom;
      totOtrosBon += oBon;
      totGanado += tg;
      totAporteGral10 += apBase;
      totAfp += afp;
      totRcIva += rc;
      totOtrosDesc += otros;
      totDescGlobal += totDesc;
      totLiq += t.liquidoPagable;
    });

    const subtotalPlanillaGeneral = Number(totAporteGral10.toFixed(2));
    const subtotalPlanillaDiferencia = Number(totAporteDif10.toFixed(2));
    const totalAporteBase = Number((subtotalPlanillaGeneral + subtotalPlanillaDiferencia).toFixed(2));

    this.totalesGrilla = {
      totalTrabajadores: this.trabajadoresGrilla.length,
      trabajadoresBajoSmn: this.trabajadoresBajoSmnLista.length,
      totalHaberBasico: Number(totHaber.toFixed(2)),
      totalBonoAntiguedad: Number(totBonoAnt.toFixed(2)),
      totalBonoProduccion: Number(totBonoProd.toFixed(2)),
      totalSubsidioFrontera: Number(totSubFron.toFixed(2)),
      totalTrabajoExtraordinario: Number(totTrabExt.toFixed(2)),
      totalPagoDominical: Number(totPagoDom.toFixed(2)),
      totalOtrosBonos: Number(totOtrosBon.toFixed(2)),
      totalGanadoGlobal: Number(totGanado.toFixed(2)),
      subtotalPlanillaGeneral,
      totalDiferenciaSmn: Number(totDiferenciaSmn.toFixed(2)),
      subtotalPlanillaDiferencia,
      totalConsolidadoAporte: totalAporteBase,
      totalAfp1271: Number(totAfp.toFixed(2)),
      totalRcIva: Number(totRcIva.toFixed(2)),
      totalOtrosDescuentos: Number(totOtrosDesc.toFixed(2)),
      totalDescuentosGlobal: Number(totDescGlobal.toFixed(2)),
      totalLiquidoPagable: Number(totLiq.toFixed(2)),
    };

    // Sección (C) Base Cotizable FORM. COT. 01
    this.seccionC = {
      permanentes: {
        nro: nroPerm,
        totalPlanilla: Number(totPerm.toFixed(2)),
        aportePct: 10,
        cod: '02',
        importe: Number(apPerm.toFixed(2)),
      },
      eventuales: {
        nro: nroEvent,
        totalPlanilla: Number(totEvent.toFixed(2)),
        aportePct: 10,
        cod: '03',
        importe: Number(apEvent.toFixed(2)),
      },
      rentistas: {
        nro: nroRent,
        totalPlanilla: Number(totRent.toFixed(2)),
        aportePct: 3,
        cod: '04',
        importe: Number(apRent.toFixed(2)),
      },
      voluntarios: {
        nro: 0,
        totalPlanilla: 0,
        aportePct: 10,
        cod: '05',
        importe: 0,
      },
      transferencia: {
        nro: 0,
        totalPlanilla: 0,
        aportePct: 0,
        cod: '06',
        importe: 0,
      },
      diferenciaSmn: {
        nro: this.trabajadoresBajoSmnLista.length,
        totalPlanilla: Number(totDiferenciaSmn.toFixed(2)),
        aportePct: 10,
        cod: '07',
        importe: subtotalPlanillaDiferencia,
      },
      totalCotizaciones: {
        nro: this.trabajadoresGrilla.length,
        totalPlanilla: Number((totPerm + totEvent + totRent + totDiferenciaSmn).toFixed(2)),
        cod: '08',
        importe: totalAporteBase,
      },
      get otros() { return this.transferencia; },
    };

    // Sección (D) y (E) Recargos DS 25714 y Total a Cancelar
    this.recalcularHojaMora();

    // Sección (F) Fecha Oficial de Declaración
    const hoy = new Date();
    const mesesNombres = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    this.fechaDeclaracionTexto = `LA PAZ, ${String(hoy.getDate()).padStart(2, '0')} DE ${mesesNombres[hoy.getMonth()]} DE ${hoy.getFullYear()}`;
  }

  private crearSolicitudPeriodo() {
    const fechaPagoValida = !this.fechaPagoMora || this.fechaPagoMora < this.fechaMinimaPago
      ? this.fechaMinimaPago
      : this.fechaPagoMora;
    return {
      versionPortal: this.versionPortal,
      convalidacion: this.esEmpresaPublica ? { id: this.convalidacionActual?.id, version: this.convalidacionActual?.version } : undefined,
      gestion: this.gestion,
      mes: this.mes,
      fechaPago: fechaPagoValida,
      tipoTramiteCot01: this.tipoTramiteCot01,
      formCot02Nro: this.formCot02Nro,
      formCot03Nro: this.formCot03Nro,
      formularioInspeccion: this.formularioInspeccion,
      regionalMora: this.regionalMora,
      empresaContacto: {
        email: this.empresaEmail,
        telefono: this.empresaTelefono,
        zona: this.empresaZona,
        calle: this.empresaCalle,
        nro: this.empresaNro,
      },
      representanteLegal: {
        nombre: this.nombreRepresentanteLegal,
        ci: this.ciRepresentanteLegal,
      },
      trabajadores: this.trabajadoresGrilla.map(t => ({
        ci: t.ci, apellidosNombres: t.apellidosNombres, cargo: t.cargo, sexo: t.sexo,
        paisNacionalidad: t.paisNacionalidad, fechaNacimiento: t.fechaNacimiento, fechaIngreso: t.fechaIngreso,
        tipoPersonal: t.tipoPersonal, horasDia: t.horasDia, diasPagados: t.diasPagados,
        haberBasico: t.haberBasico, bonoAntiguedad: t.bonoAntiguedad, bonoProduccion: t.bonoProduccion,
        subsidioFrontera: t.subsidioFrontera, trabajoExtraordinario: t.trabajoExtraordinario, pagoDominical: t.pagoDominical,
        otrosBonos: t.otrosBonos, rcIva: t.rcIva, afp: t.afp, otrosDescuentos: t.otrosDescuentos, firma: t.firma,
        ...(t.origenSigep && {
          origenSigep: true,
          itemBaja: t.itemBaja,
          cuentaBancariaEnmascarada: t.cuentaBancariaEnmascarada,
          estructuraProgramatica: t.estructuraProgramatica,
        }),
      }))
    };
  }

  verificarCot01(): void {
    if (!this.empresaActiva || this.pasoActual !== 4 || this.verificandoPeriodo || !this.esPeriodoActualDeclarable()) return;
    const periodo = this.periodoEnEdicion;
    if (!periodo || !this.trabajadoresGrilla.length || !this.liquidacionDisponible || this.cargandoUfv) return;
    this.guardarEdicionActual();
    const solicitud = this.crearSolicitudPeriodo();
    const seleccion = this.periodosSeleccionados.map(({ gestion, mes }) => ({ gestion, mes }));
    const anteriores = this.periodosSeleccionados.slice(0, this.indicePeriodoActivo - 1).map(p => p.revision?.verificacion);
    if (anteriores.some(token => !token)) return;
    this.errorVerificacion = '';
    this.verificandoPeriodo = true;
    this.confirmacionPortal = this.cotizacionesService.verificarPeriodoPortal<ExpedienteDocumentalPortal['portal']>(
      this.empresaActiva.id, solicitud, seleccion, anteriores.filter((token): token is string => !!token)
    ).subscribe({
      next: revision => {
        this.verificandoPeriodo = false;
        periodo.revision = { ...revision, solicitud };
        const siguiente = this.periodosSeleccionados.find(p => !p.revision);
        if (siguiente) {
          this.abrirPeriodo(siguiente);
          this.mostrarPaso(2);
        } else {
          this.abrirRevision();
        }
      },
      error: err => {
        this.verificandoPeriodo = false;
        this.errorVerificacion = err.error?.error?.message || 'No se pudo verificar el COT-01. Vuelva a intentarlo.';
      }
    });
  }

  private abrirRevision(): void {
    if (!this.revisionHabilitada) return;
    this.actualizarDocumentosRevision();
    this.mostrarPaso(5);
    this.pagadorPresentacion = null;
    this.trabajadoresPagador = [];
    if (!this.empresaActiva) return;
    const periodos = this.periodosVerificados.map(p => ({ ...p.revision.solicitud, verificacion: p.revision.verificacion }));
    this.consultaPagador?.unsubscribe();
    this.errorPagador = '';
    this.consultaPagador = this.cotizacionesService.candidatosPagador(this.empresaActiva.id, periodos).subscribe({
      next: trabajadores => this.trabajadoresPagador = trabajadores,
      error: err => this.errorPagador = err.error?.error?.message || 'No se pudo consultar el padrón del trámite.',
    });
  }

  private actualizarDocumentosRevision(): void {
    const fecha = new Date().toISOString();
    const fuentes: ExpedienteDocumentalPortal[] = this.declaracionFinalizada
      ? this.declaracionFinalizada.map(d => ({ codigo: d.codigoTramite, presentadaEn: d.presentadaEn, gestion: d.periodoGestion, mes: d.periodoMes, portal: d }))
      : this.periodosVerificados.map(p => ({ codigo: 'EN REVISIÓN', presentadaEn: fecha, gestion: p.gestion, mes: p.mes, portal: p.revision.portal }));
    const grupo: GrupoDeclaracionPortal = fuentes[0]?.portal.grupo ?? {
      periodos: fuentes.map(({ gestion, mes, portal }) => ({
        gestion, mes, regional: portal.formulario?.regionalMora,
        salarioCotizable: portal.formulario?.seccionC?.totalCotizaciones.totalPlanilla ?? portal.totales.totalGanadoGlobal,
        liquidacion: portal.liquidacion,
      }))
    };
    this.documentosRevision = fuentes.map(f => ({ ...datosPdfPortal(f), grupo }));
    this.liquidacionConjunta = this.documentosRevision.length > 1
      ? this.pdfDocumentosService.documentoLiquidacion(this.documentosRevision[0]) : null;
  }

  documentosDelPeriodo(datos: DatosDocumentosPortalPdf): DocumentoPortalPdfItem[] {
    return this.pdfDocumentosService.obtenerDocumentosDisponibles(datos)
      .filter(doc => !this.liquidacionConjunta || doc.tipo !== 'LIQUIDACION_MORA')
      .filter(doc => !this.esCotBloqueadoParaDocumento(datos) || doc.tipo !== 'COT_01');
  }

  get totalRevision(): number {
    return this.documentosRevision.reduce((total, p) => total + Math.round(p.importeTotalACancelar * 100), 0) / 100;
  }

  declararPlanilla(): void {
    if (!this.empresaActiva || this.pasoActual !== 5 || !this.revisionHabilitada ||
        !this.conformidad || !this.pagadorPresentacion || this.declarandoEnLinea || this.declaracionFinalizada) return;
    this.declarandoEnLinea = true;
    this.errorPresentacion = '';
    this.clavePresentacion ||= crypto.randomUUID();
    const periodos = this.periodosVerificados.map(p => ({ ...p.revision.solicitud, verificacion: p.revision.verificacion }));
    this.confirmacionPortal = this.cotizacionesService.presentarPeriodosPortal<DeclaracionPresentada>(
      this.empresaActiva.id, this.clavePresentacion, this.conformidad, periodos, this.pagadorPresentacion
    ).subscribe({
      next: declaraciones => {
        this.declarandoEnLinea = false;
        if (declaraciones.length !== periodos.length || declaraciones.some(d => !d.codigoTramite || !d.liquidacion?.resultado)) {
          this.errorPresentacion = 'La respuesta está incompleta. Consulte Mis declaraciones o vuelva a intentar el mismo envío.';
          return;
        }
        this.declaracionFinalizada = declaraciones;
        this.contextoRectificacion = null;
        this.formularioBaseRectificacion = null;
        this.cerrarPrevisualizacionPdf();
        this.actualizarDocumentosRevision();
        this.cargarMisDeclaraciones();
        this.cargarPeriodosSugeridos(true);
        this.iniciarTiempoReal();
      },
      error: err => {
        this.declarandoEnLinea = false;
        this.errorPresentacion = err.error?.error?.message || 'No se pudo confirmar la presentación. Vuelva a intentar el mismo envío.';
        if (err.status === 409 || err.status === 422) this.conformidad = false;
      }
    });
  }

  puedeEmitirDocumentos(desdeHistorial = false): boolean {
    return desdeHistorial ? !!this.documentoHistorialSeleccionado && !this.historialEsBorrador
      : this.pasoActual === 5 && !!this.declaracionFinalizada && this.conformidad;
  }

  get documentosDescargaHistorial(): DocumentoPortalPdfItem[] {
    if (!this.documentoHistorialSeleccionado) return [];
    return this.pdfDocumentosService
      .obtenerDocumentosDisponibles(this.documentoHistorialSeleccionado)
      .filter(doc => !this.esCotBloqueadoParaDocumento(this.documentoHistorialSeleccionado) || doc.tipo !== 'COT_01');
  }

  async descargarDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false, documento?: DatosDocumentosPortalPdf): Promise<void> {
    const datos = desdeHistorial ? this.documentoHistorialSeleccionado : documento;
    if (this.esCotBloqueadoParaDocumento(datos) && tipo === 'COT_01') {
      this.mostrarAlerta(
        'FORM-COT-01 Bloqueado',
        'Este período corresponde a meses en mora / Plan de Pagos. El FORM-COT-01 se habilitará recién cuando pague el 100% de las cuotas de su Tabla de Amortización.'
      );
      return;
    }
    if (!datos || this.generandoPdf || !this.puedeEmitirDocumentos(desdeHistorial)) return;
    this.generandoPdf = true;
    try {
      const respuesta = await firstValueFrom(this.emisionDocumental.portal(datos.codigoTramiteCut, tipo));
      const archivo = this.emisionDocumental.archivo(respuesta, tipo + '.pdf');
      this.emisionDocumental.descargar(archivo.blob, archivo.nombre);
      if (desdeHistorial) this.cargarRegistroDocumental(datos.codigoTramiteCut);
      this.mostrarToast(`PDF descargado: ${archivo.nombre}`);
    } catch {
      this.mostrarAlerta('Error al generar PDF', 'No se pudo recuperar el PDF del registro documental. Vuelva a intentar.');
    } finally {
      this.generandoPdf = false;
    }
  }

  async previsualizarDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false, documento?: DatosDocumentosPortalPdf): Promise<void> {
    const datos = desdeHistorial ? this.documentoHistorialSeleccionado : documento;
    if (this.esCotBloqueadoParaDocumento(datos) && tipo === 'COT_01') {
      this.mostrarAlerta(
        'FORM-COT-01 Bloqueado',
        'Este período corresponde a meses en mora / Plan de Pagos. El FORM-COT-01 se habilitará recién cuando pague el 100% de las cuotas de su Tabla de Amortización.'
      );
      return;
    }
    if (!datos || this.generandoPdf) return;
    this.generandoPdf = true;
    try {
      const { doc, nombreArchivo } = await this.pdfDocumentosService.construirDocumento(tipo, datos);
      if (desdeHistorial ? datos !== this.documentoHistorialSeleccionado : this.pasoActual !== 5 || !this.documentosRevision.includes(datos)) return;
      this.cerrarPrevisualizacionPdf();
      this.pdfDocumentosService.marcarPrevisualizacion(doc);
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const item = this.pdfDocumentosService.obtenerDocumentosDisponibles(datos).find(d => d.tipo === tipo);
      this.visorPdfPortal = {
        abierto: true,
        tipo,
        titulo: item?.etiqueta ? item.etiqueta.replace(/^Descargar\s+/i, 'Previsualización: ') : `Previsualización PDF (${nombreArchivo})`,
        nombreArchivo,
        desdeHistorial,
        datos,
        blobUrl,
        urlSegura: this.sanitizer.bypassSecurityTrustResourceUrl(`${blobUrl}#toolbar=0`),
      };
    } catch {
      this.mostrarAlerta('Error al previsualizar PDF', 'No se pudo generar la vista previa del documento PDF.');
    } finally {
      this.generandoPdf = false;
    }
  }

  cerrarPrevisualizacionPdf(): void {
    if (this.visorPdfPortal?.blobUrl) {
      URL.revokeObjectURL(this.visorPdfPortal.blobUrl);
    }
    this.visorPdfPortal = null;
    this.focoAnteriorPdf?.focus({ preventScroll: true });
    this.focoAnteriorPdf = undefined;
  }
  descargarDocumentoPago(dec: { codigoTramite: string }, complementaria = false): void {
    this.cotizacionesService.documentoPagoPortal(dec.codigoTramite, complementaria).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a'); enlace.href = url;
        enlace.download = `${complementaria ? 'Complementaria' : 'Recibo'}_${dec.codigoTramite}.pdf`;
        enlace.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.mostrarAlerta('Documento no disponible', 'No se pudo recuperar el documento confirmado. Actualice el historial y vuelva a intentar.')
    });
  }

  irAHistorialDesdeConfirmacion(): void {
    this.abrirVistaDashboard('historial');
  }

  iniciarOtraDeclaracion(): void {
    this.contextoRectificacion = null;
    this.pagadorAnteriorRectificacion = null;
    this.formularioBaseRectificacion = null;
    this.reiniciarDeclaracion();
    this.cargarPeriodosSugeridos(false);
  }

  puedeDescargarDocumentosHistorial(dec: any): boolean {
    if (!dec) return false;
    const estado = String(dec?.estado || dec?.pls_estado || '').toUpperCase();
    return [
      'PRESENTADA',
      'PENDIENTE',
      'EN_REVISION',
      'BORRADOR',
      'APROBADA',
      'PARCIAL',
      'VIGENTE',
      'EN_MORA',
    ].includes(estado);
  }

  verDocumentosPeriodoPresentado(item: PeriodoSugeridoPortal, event?: Event): void {
    event?.stopPropagation();
    const existente = this.misDeclaraciones.find(
      (d) =>
        Number(d.periodoGestion ?? d.pls_periodo_gestion) === item.gestion &&
        Number(d.periodoMes ?? d.pls_periodo_mes) === item.mes
    );
    this.vistaDashboard = 'historial';
    this.menuMovilAbierto = false;
    if (existente) {
      this.abrirDocumentosHistorial(existente);
      return;
    }
    if (!this.empresaActiva) return;
    this.cargandoDeclaraciones = true;
    this.cotizacionesService.listarMisDeclaracionesPortal(this.empresaActiva.id).subscribe({
      next: (decs) => {
        this.cargandoDeclaraciones = false;
        this.misDeclaraciones = decs || [];
        const encontrado = this.misDeclaraciones.find(
          (d) =>
            Number(d.periodoGestion ?? d.pls_periodo_gestion) === item.gestion &&
            Number(d.periodoMes ?? d.pls_periodo_mes) === item.mes
        );
        if (encontrado) {
          this.abrirDocumentosHistorial(encontrado);
        }
      },
      error: () => {
        this.cargandoDeclaraciones = false;
      }
    });
  }

  async imprimirDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false, documento?: DatosDocumentosPortalPdf): Promise<void> {
    const datos = desdeHistorial ? this.documentoHistorialSeleccionado : documento;
    if (!datos || this.generandoPdf || !this.puedeEmitirDocumentos(desdeHistorial)) return;
    this.generandoPdf = true;
    try {
      const respuesta = await firstValueFrom(this.emisionDocumental.portal(datos.codigoTramiteCut, tipo));
      const archivo = this.emisionDocumental.archivo(respuesta, tipo + '.pdf');
      if (desdeHistorial) this.cargarRegistroDocumental(datos.codigoTramiteCut);
      this.emisionDocumental.imprimir(archivo.blob, () => {
        void this.mostrarAlerta('Impresión no disponible', 'Descargue el PDF para imprimirlo desde su visor.');
      });
    } catch {
      this.mostrarAlerta('Error al imprimir PDF', 'No se pudo preparar el documento para impresión. Puede descargarlo o usar "Imprimir todo".');
    } finally {
      this.generandoPdf = false;
    }
  }

  async imprimirTodoDesdeHistorial(documento?: DatosDocumentosPortalPdf, desdeHistorial = true): Promise<void> {
    const doc = desdeHistorial ? this.documentoHistorialSeleccionado : documento;
    if (this.esCotBloqueadoParaDocumento(doc)) {
      this.mostrarAlerta(
        'FORM-COT-01 Bloqueado',
        'Este período corresponde a meses en mora / Plan de Pagos. Descargue o imprima solo su Planilla de Sueldos; el FORM-COT-01 se habilitará cuando pague todas las cuotas de su Tabla de Amortización.'
      );
      return;
    }
    if (!doc || this.imprimiendoHistorial || !this.puedeEmitirDocumentos(desdeHistorial)) return;
    this.imprimiendoHistorial = true;
    try {
      const respuesta = await firstValueFrom(this.emisionDocumental.portal(doc.codigoTramiteCut, 'PAQUETE_TRAMITE'));
      const archivo = this.emisionDocumental.archivo(respuesta, 'Documentos.pdf');
      if (desdeHistorial) this.cargarRegistroDocumental(doc.codigoTramiteCut);
      this.emisionDocumental.imprimir(archivo.blob, () => {
        void this.mostrarAlerta('Impresión no disponible', 'Abra los PDF registrados para imprimirlos desde su visor.');
      });
    } catch {
      void this.mostrarAlerta('No se pudo preparar el paquete', 'Vuelva a intentar desde el historial o abra los PDF de cada período.');
    } finally {
      this.imprimiendoHistorial = false;
    }
  }

  etiquetaEstadoDeclaracion(estado: string): string {
    switch (estado?.toUpperCase()) {
      case 'APROBADA': return 'Aprobada';
      case 'PRESENTADA': return 'Presentada';
      case 'BORRADOR': return 'Borrador';
      case 'PENDIENTE': return 'Pendiente';
      case 'OBSERVADA': return 'Observada';
      case 'RECHAZADA': return 'Rechazada';
      case 'VIGENTE': return 'Al día';
      default: return estado || 'No disponible';
    }
  }

  abrirDocumentosHistorial(dec: any, boton?: HTMLButtonElement): void {
    if (!this.empresaActiva || !dec) return;
    this.consultaDocumentosHistorial?.unsubscribe();
    this.consultaRegistroDocumental?.unsubscribe();
    this.documentoHistorialSeleccionado = null;
    this.consultaPagador?.unsubscribe();
    this.pagadorHistorial = null;
    this.trabajadoresPagadorHistorial = [];
    this.editandoPagador = false;
    this.nuevoPagador = null;
    this.errorPagador = '';
    this.documentosRegistrados = [];
    this.errorRegistroDocumental = false;
    this.botonDocumentosHistorial = boton;
    const mostrar = (datos: any) => {
      if (this.vistaDashboard !== 'historial') return;
      this.historialEsBorrador = String(datos.estado || datos.pls_estado).toUpperCase() === 'BORRADOR';
      this.documentoHistorialSeleccionado = this.construirDatosPdfDesdeHistorial(datos);
      const codigo = this.documentoHistorialSeleccionado?.codigoTramiteCut;
      if (codigo && !this.historialEsBorrador) {
        this.cargarRegistroDocumental(codigo);
        this.cargarPagadorHistorial(codigo);
      }
      requestAnimationFrame(() => {
        if (!boton || this.botonDocumentosHistorial === boton) this.panelDocumentosHistorial?.nativeElement.focus();
      });
    };
    if (Array.isArray(dec.detalles) && dec.detalles.length > 0) {
      mostrar(dec);
      return;
    }
    const refCut = String(dec.codigoTramite || dec.id || '');
    if (!refCut || !this.cotizacionesService.buscarPlanillaPorCut) {
      mostrar(dec);
      return;
    }
    this.consultaDocumentosHistorial = this.cotizacionesService.buscarPlanillaPorCut(refCut).subscribe({
      next: (planillaCompleta) => mostrar({ ...dec, ...planillaCompleta }),
      error: () => mostrar(dec)
    });
  }

  cerrarDocumentosHistorial(): void {
    this.consultaPagador?.unsubscribe();
    this.cargandoPagador = false;
    this.consultaDocumentosHistorial?.unsubscribe();
    this.consultaRegistroDocumental?.unsubscribe();
    this.documentoHistorialSeleccionado = null;
    this.botonDocumentosHistorial?.focus();
    this.botonDocumentosHistorial = undefined;
  }

  private cargarPagadorHistorial(codigo: string): void {
    this.cargandoPagador = true;
    this.consultaPagador = this.cotizacionesService.consultarPagador(codigo).subscribe({
      next: ({ representante, trabajadores }) => {
        this.cargandoPagador = false;
        this.pagadorHistorial = representante;
        this.trabajadoresPagadorHistorial = trabajadores;
      },
      error: err => {
        this.cargandoPagador = false;
        this.errorPagador = err.error?.error?.message || 'No se pudo consultar la designación.';
      },
    });
  }

  async guardarPagadorHistorial(): Promise<void> {
    const codigo = this.documentoHistorialSeleccionado?.codigoTramiteCut;
    const nuevo = this.nuevoPagador;
    if (!codigo || !nuevo || this.cargandoPagador) return;
    const alerta = await this.alertCtrl.create({ header: 'Cambiar representante/pagador',
      message: '¿Confirma la nueva designación para este trámite?',
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Confirmar', role: 'confirm' }] });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role !== 'confirm' || this.documentoHistorialSeleccionado?.codigoTramiteCut !== codigo) return;
    this.cargandoPagador = true;
    this.errorPagador = '';
    this.consultaPagador = this.cotizacionesService.cambiarPagador(codigo, this.pagadorHistorial?.version ?? 0, nuevo).subscribe({
      next: pagador => {
        this.cargandoPagador = false;
        this.pagadorHistorial = pagador;
        this.editandoPagador = false;
        this.nuevoPagador = null;
        void this.mostrarToast('Representante/pagador actualizado.');
      },
      error: err => {
        this.cargandoPagador = false;
        this.errorPagador = err.error?.error?.message || 'No se pudo actualizar la designación.';
        if (err.status === 409) this.cargarPagadorHistorial(codigo);
      },
    });
  }

  private cargarRegistroDocumental(codigo: string): void {
    if (this.documentoHistorialSeleccionado?.codigoTramiteCut !== codigo) return;
    this.consultaRegistroDocumental?.unsubscribe();
    this.errorRegistroDocumental = false;
    this.consultaRegistroDocumental = this.emisionDocumental.documentosTramite(codigo).subscribe({
      next: respuesta => { this.documentosRegistrados = respuesta.data; },
      error: () => { this.errorRegistroDocumental = true; }
    });
  }

  async descargarDocumentoRegistrado(documento: DocumentoRegistrado, ver = false): Promise<void> {
    if (this.generandoPdf) return;
    this.generandoPdf = true;
    try {
      const respuesta = await firstValueFrom(this.emisionDocumental.copia(documento.uuid, true));
      const archivo = this.emisionDocumental.archivo(respuesta, documento.codigo + '.pdf');
      if (ver) {
        this.cerrarPrevisualizacionPdf();
        const blobUrl = URL.createObjectURL(archivo.blob);
        this.visorPdfPortal = { abierto: true, titulo: documento.titulo, nombreArchivo: archivo.nombre,
          desdeHistorial: true, blobUrl, urlSegura: this.sanitizer.bypassSecurityTrustResourceUrl(blobUrl) };
      } else this.emisionDocumental.descargar(archivo.blob, archivo.nombre);
    } catch {
      void this.mostrarAlerta('Copia no disponible', 'No se pudo descargar el documento inscrito.');
    } finally {
      this.generandoPdf = false;
    }
  }

  private mapTrabajadorPdf(t: TrabajadorGrilla): TrabajadorPdfItem {
    const afp = Number(t.afp) || 0;
    const rcIva = Number(t.rcIva) || 0;
    const otrosDescuentos = Number(t.otrosDescuentos) || 0;
    const totalDescuentos = t.totalDescuentos !== undefined
      ? Number(t.totalDescuentos)
      : Number((afp + rcIva + otrosDescuentos).toFixed(2));

    return {
      ci: t.ci,
      apellidosNombres: t.apellidosNombres,
      paisNacionalidad: t.paisNacionalidad || 'Bolivia',
      fechaNacimiento: t.fechaNacimiento || '—',
      sexo: t.sexo || 'V',
      cargo: t.cargo,
      fechaIngreso: t.fechaIngreso || '—',
      horasDia: Number(t.horasDia) || (t.esMenorSmn ? 4 : 8),
      diasPagados: Number(t.diasPagados) || 30,
      haberBasico: Number(t.haberBasico) || 0,
      bonoAntiguedad: Number(t.bonoAntiguedad) || 0,
      bonoProduccion: Number(t.bonoProduccion) || 0,
      subsidioFrontera: Number(t.subsidioFrontera) || 0,
      trabajoExtraordinario: Number(t.trabajoExtraordinario) || 0,
      pagoDominical: Number(t.pagoDominical) || 0,
      otrosBonos: Number(t.otrosBonos) || 0,
      totalBonos: this.totalBonosTrabajador(t),
      totalGanado: Number(t.totalGanado) || 0,
      afp,
      rcIva,
      otrosDescuentos,
      totalDescuentos,
      liquidoPagable: Number(t.liquidoPagable) || 0,
      tipoPersonal: t.tipoPersonal || 'PERMANENTE',
      esMenorSmn: Boolean(t.esMenorSmn),
      diferenciaSmn: Number(t.diferenciaSmn) || 0,
      aporteBonos10: this.aporteBonos10Trabajador(t),
      aporteDiferencia10: Number(t.aporteDiferencia10) || 0,
      aporteTotalTrabajador: Number(t.aporteTotalTrabajador) || 0,
      ...(t.origenSigep && {
        origenSigep: true,
        itemBaja: t.itemBaja,
        cuentaBancariaEnmascarada: t.cuentaBancariaEnmascarada,
        estructuraProgramatica: t.estructuraProgramatica,
      }),
    };
  }

  descargarExcelSigepHistorial(): void {
    const idSigep = this.documentoHistorialSeleccionado?.sigep?.id;
    if (!idSigep || this.generandoPdf) return;
    this.generandoPdf = true;
    this.validacionPlanillas.exportarSigep(idSigep).subscribe({
      next: blob => {
        this.generandoPdf = false;
        const nombre = `planilla-convalidada-sigep-${this.documentoHistorialSeleccionado?.gestion}-${String(this.documentoHistorialSeleccionado?.mes).padStart(2, '0')}.xlsx`;
        this.emisionDocumental.descargar(blob, nombre);
        this.mostrarToast(`Excel descargado: ${nombre}`);
      },
      error: () => {
        this.generandoPdf = false;
        void this.mostrarAlerta('Excel no disponible', 'No se pudo generar la planilla SIGEP convalidada.');
      },
    });
  }

  private construirDatosPdfDesdeHistorial(dec: any): DatosDocumentosPortalPdf {
    if (dec.portalDatos?.grupo && dec.presentadaEn) {
      return datosPdfPortal({ codigo: dec.codigoTramite, gestion: dec.periodoGestion, mes: dec.periodoMes,
        presentadaEn: dec.presentadaEn, portal: dec.portalDatos });
    }
    const emp = this.empresaActiva!;
    const gestionHist = Number(dec.periodoGestion ?? dec.pls_periodo_gestion ?? this.gestion);
    const mesHist = Number(dec.periodoMes ?? dec.pls_periodo_mes ?? this.mes);
    const cutHist =
      dec.codigoTramite ||
      `NTC-${this.obtenerSiglaRegionalActual()}-${String(gestionHist).slice(-2)}-${String(dec.id || dec.pls_id || 1).padStart(6, '0')}`;

    const nominaDigital = dec.portalDatos?.trabajadores;
    const trabajadores: TrabajadorPdfItem[] = Array.isArray(nominaDigital)
      ? nominaDigital.map((t: TrabajadorGrilla) => this.mapTrabajadorPdf(t))
      : (dec.detalles || []).map((d: any) => {
      const obs = String(d.observacion || '');
      const diasMatch = obs.match(/D[ií]as:\s*(\d+)/i);
      const sexoMatch = obs.match(/Sexo:\s*([VMF])/i);
      const ingMatch = obs.match(/Ingreso:\s*([^\s|]+)/i);
      const diasPagados = diasMatch ? Number(diasMatch[1]) : 30;
      const sexo = sexoMatch ? (sexoMatch[1].toUpperCase() === 'F' ? 'M' : sexoMatch[1].toUpperCase()) : 'V';
      const fechaIngreso = ingMatch ? ingMatch[1] : '—';
      const tg = Number(d.totalGanado) || 0;
      const hb = d.haberBasico !== null && d.haberBasico !== undefined ? Number(d.haberBasico) : tg;
      const otrosBonos = Math.max(0, Number((tg - hb).toFixed(2)));
      const afp = Number((tg * 0.1271).toFixed(2));
      const tipoPersonal = Number(d.porcentajeAporte) === 3 ? 'RENTISTA' : 'PERMANENTE';
      const esMenorSmn = d.esMenorSmn !== undefined || d.esPlanillaDiferencia !== undefined
        ? Boolean(d.esMenorSmn ?? d.esPlanillaDiferencia)
        : (tipoPersonal !== 'RENTISTA' && hb < this.SMN_VIGENTE);
      const difCalc = esMenorSmn ? Number(Math.max(0, this.SMN_VIGENTE - hb).toFixed(2)) : 0;
      const apDifCalc = esMenorSmn ? Number((difCalc * 0.10).toFixed(2)) : 0;
      return {
        ci: String(d.ciTrabajador || ''),
        apellidosNombres: String(d.nombreTrabajador || ''),
        paisNacionalidad: 'Bolivia',
        fechaNacimiento: '—',
        sexo,
        cargo: String(d.cargo || 'EMPLEADO'),
        fechaIngreso,
        horasDia: esMenorSmn ? 4 : 8,
        diasPagados,
        haberBasico: hb,
        bonoAntiguedad: 0,
        bonoProduccion: 0,
        subsidioFrontera: 0,
        trabajoExtraordinario: 0,
        pagoDominical: 0,
        otrosBonos,
        totalGanado: tg,
        afp,
        rcIva: 0,
        otrosDescuentos: 0,
        totalDescuentos: afp,
        liquidoPagable: Number(Math.max(0, tg - afp).toFixed(2)),
        tipoPersonal,
        esMenorSmn,
        diferenciaSmn: d.diferenciaSmn !== undefined ? Number(d.diferenciaSmn) : difCalc,
        aporteDiferencia10: d.aporteDiferencia10 !== undefined ? Number(d.aporteDiferencia10) : apDifCalc,
        aporteTotalTrabajador: Number(d.aporteTotalTrabajador ?? d.montoAporte) || 0,
      };
    });

    const trabajadoresBajoSmn = trabajadores.filter((t) => t.esMenorSmn);
    const totalGanadoGlobal = trabajadores.reduce((acc, t) => acc + t.totalGanado, 0);
    const totalBonoAntiguedad = trabajadores.reduce((acc, t) => acc + t.bonoAntiguedad, 0);
    const totalBonoProduccion = trabajadores.reduce((acc, t) => acc + (Number(t.bonoProduccion) || 0), 0);
    const totalSubsidioFrontera = trabajadores.reduce((acc, t) => acc + (Number(t.subsidioFrontera) || 0), 0);
    const totalTrabajoExtraordinario = trabajadores.reduce((acc, t) => acc + (Number(t.trabajoExtraordinario) || 0), 0);
    const totalPagoDominical = trabajadores.reduce((acc, t) => acc + (Number(t.pagoDominical) || 0), 0);
    const totalHaberBasico = trabajadores.reduce((acc, t) => acc + t.haberBasico, 0);
    const totalOtrosBonos = trabajadores.reduce((acc, t) => acc + t.otrosBonos, 0);
    const totalAfp1271 = trabajadores.reduce((acc, t) => acc + t.afp, 0);
    const totalRcIva = trabajadores.reduce((acc, t) => acc + (Number(t.rcIva) || 0), 0);
    const totalOtrosDescuentos = trabajadores.reduce((acc, t) => acc + (Number(t.otrosDescuentos) || 0), 0);
    const totalDescuentosGlobal = trabajadores.reduce((acc, t) => acc + (Number(t.totalDescuentos) || t.afp), 0);
    const totalLiquidoPagable = trabajadores.reduce((acc, t) => acc + t.liquidoPagable, 0);
    const totalConsolidadoAporte = trabajadores.reduce((acc, t) => acc + t.aporteTotalTrabajador, 0);
    const totalDiferenciaSmn = trabajadoresBajoSmn.reduce((acc, t) => acc + t.diferenciaSmn, 0);
    const subtotalPlanillaDiferencia = trabajadoresBajoSmn.reduce((acc, t) => acc + t.aporteDiferencia10, 0);
    const subtotalPlanillaGeneral = Number(dec.subtotalAporteGeneral ?? trabajadores.reduce((a, t) => a + t.totalGanado * 0.1, 0));

    const liqPortal = dec.portalDatos?.liquidacion || dec.liquidacionPortal || null;
    const resPortal = liqPortal?.resultado || null;
    const cot01 = dec.portalDatos?.formulario || liqPortal?.cot01 || {};
    const liqDb = Array.isArray(dec.liquidaciones) && dec.liquidaciones.length > 0 ? dec.liquidaciones[0] : null;
    const sancionDb = dec.sancion || null;

    const aporteBase = Number(resPortal?.aporteBaseMora ?? dec.totalAporteConsolidado ?? dec.totalAporte ?? (subtotalPlanillaGeneral + subtotalPlanillaDiferencia));
    const actualizacionUfv = Number(resPortal?.actualizacionMora ?? (liqDb ? Math.max(0, Number(liqDb.montoActualizadoUfv) - Number(liqDb.montoOriginal)) : 0));
    const intereses = Number(resPortal?.interesMora ?? liqDb?.interesesMora ?? 0);
    const multa10Interes = Number(resPortal?.multa10InteresMora ?? liqDb?.multaSobreIntereses ?? 0);
    const multa1PorcientoPlazo = Number(resPortal?.multa1PorcientoPlazoMora ?? sancionDb?.montoMulta ?? 0);
    const totalRecargos = Number(resPortal?.totalRecargosMora ?? (actualizacionUfv + intereses + multa10Interes + multa1PorcientoPlazo));
    const totalLiquidacion = Number(resPortal?.totalLiquidacionMora ?? (aporteBase + totalRecargos));
    const diasRetraso = Number(resPortal?.diasRetrasoMora ?? liqDb?.diasMora ?? 0);
    const esPeriodoEnMora = Boolean(resPortal?.esPeriodoEnMora ?? (diasRetraso > 0 || totalRecargos > 0));

    const transObj = cot01.seccionC?.transferencia || cot01.seccionC?.otros || { nro: 0, totalPlanilla: 0, importe: 0 };
    const seccionC = {
      permanentes: cot01.seccionC?.permanentes || {
        nro: trabajadores.length,
        totalPlanilla: Number(totalGanadoGlobal.toFixed(2)),
        importe: Number(subtotalPlanillaGeneral.toFixed(2)),
      },
      eventuales: cot01.seccionC?.eventuales || { nro: 0, totalPlanilla: 0, importe: 0 },
      rentistas: cot01.seccionC?.rentistas || { nro: 0, totalPlanilla: 0, importe: 0 },
      voluntarios: cot01.seccionC?.voluntarios || { nro: 0, totalPlanilla: 0, importe: 0 },
      transferencia: transObj,
      diferenciaSmn: cot01.seccionC?.diferenciaSmn || {
        nro: trabajadoresBajoSmn.length,
        totalPlanilla: Number(totalDiferenciaSmn.toFixed(2)),
        importe: Number(subtotalPlanillaDiferencia.toFixed(2)),
      },
      otros: transObj,
      totalCotizaciones: cot01.seccionC?.totalCotizaciones || {
        nro: trabajadores.length,
        totalPlanilla: Number((totalGanadoGlobal + totalDiferenciaSmn).toFixed(2)),
        importe: Number(aporteBase.toFixed(2)),
      },
    };

    return {
      codigoTramiteCut: cutHist,
      gestion: gestionHist,
      mes: mesHist,
      nombreMes: this.nombreMes(mesHist),
      fechaDeclaracionTexto: dec.presentadaEn
        ? new Intl.DateTimeFormat('es-BO', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/La_Paz' }).format(new Date(dec.presentadaEn))
        : dec.fechaPresentacion ? `LA PAZ, ${dec.fechaPresentacion}` : this.fechaDeclaracionTexto || this.fechaDeclaracion,
      empresa: {
        razonSocial: emp.razonSocial,
        numeroPatronal: emp.numeroPatronal,
        nit: emp.nit,
        tipoEmpresa: this.tipoEmpresaTexto,
        email: cot01.empresaContacto?.email ?? this.empresaEmail,
        telefono: cot01.empresaContacto?.telefono ?? this.empresaTelefono,
        zona: cot01.empresaContacto?.zona ?? this.empresaZona,
        calle: cot01.empresaContacto?.calle ?? this.empresaCalle,
        nro: cot01.empresaContacto?.nro ?? this.empresaNro,
      },
      representanteLegal: {
        nombre: cot01.representanteLegal?.nombre || this.nombreRepresentanteLegal,
        ci: cot01.representanteLegal?.ci || this.ciRepresentanteLegal,
      },
      tipoTramiteCot01: cot01.tipoTramiteCot01 || 'REGULAR',
      formCot02Nro: cot01.formCot02Nro || '',
      formCot03Nro: cot01.formCot03Nro || '',
      formularioInspeccion: cot01.formularioInspeccion || '',
      smnVigente: this.SMN_VIGENTE,
      trabajadores,
      trabajadoresBajoSmn,
      totales: {
        totalHaberBasico: Number(totalHaberBasico.toFixed(2)),
        totalBonoAntiguedad: Number(totalBonoAntiguedad.toFixed(2)),
        totalBonoProduccion: Number(totalBonoProduccion.toFixed(2)),
        totalSubsidioFrontera: Number(totalSubsidioFrontera.toFixed(2)),
        totalTrabajoExtraordinario: Number(totalTrabajoExtraordinario.toFixed(2)),
        totalPagoDominical: Number(totalPagoDominical.toFixed(2)),
        totalOtrosBonos: Number(totalOtrosBonos.toFixed(2)),
        totalGanadoGlobal: Number(totalGanadoGlobal.toFixed(2)),
        totalDiferenciaSmn: Number(totalDiferenciaSmn.toFixed(2)),
        subtotalPlanillaDiferencia: Number(subtotalPlanillaDiferencia.toFixed(2)),
        totalAfp1271: Number(totalAfp1271.toFixed(2)),
        totalRcIva: Number(totalRcIva.toFixed(2)),
        totalOtrosDescuentos: Number(totalOtrosDescuentos.toFixed(2)),
        totalDescuentosGlobal: Number(totalDescuentosGlobal.toFixed(2)),
        totalLiquidoPagable: Number(totalLiquidoPagable.toFixed(2)),
        totalConsolidadoAporte: Number(totalConsolidadoAporte.toFixed(2)),
      },
      seccionC,
      mora: {
        esPeriodoEnMora,
        regionalMora: cot01.regionalMora || this.regionalMora,
        fechaObligacionFormal: liqPortal?.fechaObligacionFormal || '',
        fechaPago: liqPortal?.fechaPago || dec.fechaPresentacion || '',
        fechaAnteriorPago: liqPortal?.fechaAnteriorPago || '',
        diasRetraso,
        tasaInteresAnual: Number(liqDb?.tasaInteresBcb ?? this.tasaInteresAnualMora),
        salarioCotizableUltimaPlanilla: Number(resPortal?.salarioCotizableUltimaPlanilla ?? totalGanadoGlobal ?? this.SMN_VIGENTE),
        cotizacionUltimaPlanilla: Number(resPortal?.cotizacionUltimaPlanilla ?? (totalGanadoGlobal * 0.1)),
        ufvFechaObligacion: liqPortal?.ufvObligacion?.valor ?? liqDb?.ufvVencimiento ?? null,
        ufvFechaAnteriorPago: liqPortal?.ufvPago?.valor ?? liqDb?.ufvLiquidacion ?? null,
        factorUfv: Number(resPortal?.factorUfvMora ?? liqDb?.factorUfv ?? 1),
        aporteBase,
        aporteActualizado: Number(resPortal?.aporteActualizadoMora ?? liqDb?.montoActualizadoUfv ?? aporteBase),
        actualizacionUfv,
        intereses,
        multa10Interes,
        cotizacionUltimaActualizada: Number(resPortal?.cotizacionUltimaActualizada ?? liqDb?.montoActualizadoUfv ?? aporteBase),
        multa1PorcientoPlazo,
        totalRecargos,
        totalLiquidacion,
      },
      importeTotalACancelar: Number(totalLiquidacion.toFixed(2)),
      importeTotalEnLetras: cot01.importeTotalEnLetras || numeroALetras(totalLiquidacion),
      grupo: dec.portalDatos?.grupo,
      sigep: dec.portalDatos?.sigep || null,
    };
  }

  cargarMisDeclaraciones(): void {
    if (!this.empresaActiva) return;
    this.cargarHabilitacionConvenioPortal();
    this.cargandoDeclaraciones = true; this.errorDeclaraciones = '';
    const empresaConsultada = this.empresaActiva.id;
    this.consultaHistorial?.unsubscribe();
    this.consultaHistorial = this.cotizacionesService
      .listarMisDeclaracionesPortal(this.empresaActiva.id)
      .subscribe({
        next: (decs) => {
          this.cargandoDeclaraciones = false;
          if (this.empresaActiva?.id === empresaConsultada) this.misDeclaraciones = decs || [];
        },
        error: () => {
          this.cargandoDeclaraciones = false; this.errorDeclaraciones = 'No se pudo actualizar el historial. Se conservan los últimos datos confirmados.';
        }
      });
  }

  cargarHabilitacionConvenioPortal(): void {
    if (!this.empresaActiva) return;
    const empresaId = this.empresaActiva.id;
    this.cotizacionesService.obtenerHabilitacionConvenioPortal(empresaId).subscribe({
      next: hab => {
        if (this.empresaActiva?.id !== empresaId) return;
        this.habilitacionConvenio = hab;
        if (hab?.habilitado && hab?.cotBloqueado && this.avisoHabilitacionMostradoParaEmpresaId !== empresaId) {
          this.avisoHabilitacionMostradoParaEmpresaId = empresaId;
          const mesesTxt = (hab.mesesHabilitados || []).length > 0
            ? hab.mesesHabilitados.join(', ')
            : 'los meses en mora';
          this.mostrarAlerta(
            'Planillas de Endeudamiento Habilitadas',
            `1) Primero debe ir a Afiliaciones y actualizar sus trabajadores/empleadores. ` +
            `2) Luego suba únicamente las planillas de: ${mesesTxt}. ` +
            `3) El sistema NO le permitirá generar el FORM-COT-01 hasta que pague el 100% de las cuotas de su Tabla de Amortización.`
          );
        }
      },
      error: () => {
        this.habilitacionConvenio = null;
      }
    });

    this.cotizacionesService.obtenerSenalConvenioPortal(empresaId).subscribe({
      next: senal => {
        if (this.empresaActiva?.id !== empresaId) return;
        this.senalConvenioPortal = senal;
        if (senal?.proximaCuota?.fechaDeposito) {
          this.fechaDepositoCuotaPortal = senal.proximaCuota.fechaDeposito;
        }
      },
      error: () => {
        this.senalConvenioPortal = null;
      }
    });
  }

  alCambiarFechaDepositoCuotaPortal(nuevaFecha: string): void {
    this.fechaDepositoCuotaPortal = nuevaFecha;
    const empId = this.empresaActiva?.id;
    if (!empId || !nuevaFecha || !/^\d{4}-\d{2}-\d{2}$/.test(nuevaFecha)) return;
    this.cotizacionesService.obtenerSenalConvenioPortal(empId, nuevaFecha).subscribe({
      next: senal => {
        if (this.empresaActiva?.id !== empId) return;
        this.senalConvenioPortal = senal;
      },
      error: () => {}
    });
  }

  cerrarVisorOrdenCuotaPortal(): void {
    if (this.visorOrdenCuotaPortal?.rawUrl) {
      window.URL.revokeObjectURL(this.visorOrdenCuotaPortal.rawUrl);
    }
    this.visorOrdenCuotaPortal = null;
  }

  descargarOrdenCuotaPortalEnVisor(): void {
    if (!this.visorOrdenCuotaPortal) return;
    const a = document.createElement('a');
    a.href = this.visorOrdenCuotaPortal.rawUrl;
    a.download = this.visorOrdenCuotaPortal.nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async abrirOrdenDepositoCuotaPortalPdf(): Promise<void> {
    const prox = this.senalConvenioPortal?.proximaCuota;
    const conv = this.senalConvenioPortal?.convenio;
    if (!prox || !conv || !prox.ufvDisponible || prox.montoActualizadoBs <= 0 || this.generandoPdf) return;

    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const razon = prox.empresaNombre || this.empresaActiva?.razonSocial || 'EMPRESA EMPLEADORA';
    const nit = prox.nit || this.empresaActiva?.nit || 'S/N';
    const nitLimpio = String(nit).replace(/[^a-zA-Z0-9_-]/g, '');

    this.generandoPdf = true;
    try {
      const respuesta = await firstValueFrom(
        this.emisionDocumental.portalConvenioOrdenCuota(conv.id, prox.id, prox.fechaDeposito)
      );
      const archivo = this.emisionDocumental.archivo(
        respuesta,
        `Orden-Cuota-${prox.numeroCuota}-${nitLimpio}.pdf`
      );
      this.cerrarVisorOrdenCuotaPortal();
      const rawUrl = window.URL.createObjectURL(archivo.blob);
      this.visorOrdenCuotaPortal = {
        titulo: `Orden de Depósito — Cuota #${prox.numeroCuota} (${conv.numeroConvenio})`,
        subtitulo: `${razon} · Monto exacto UFV del ${prox.fechaDeposito}: Bs ${fmt(prox.montoActualizadoBs)}`,
        urlSegura: this.sanitizer.bypassSecurityTrustResourceUrl(rawUrl),
        rawUrl,
        nombreArchivo: archivo.nombre
      };
    } catch {
      void this.mostrarAlerta(
        'No se pudo emitir la Orden de Depósito',
        'Verifique la fecha de depósito con UFV publicada e intente nuevamente.'
      );
    } finally {
      this.generandoPdf = false;
    }
  }

  get mesesEndeudamientoLista(): Array<{ gestion: number; mes: number; label: string; clave: string; yaSubida: boolean }> {
    const mesesNombres = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    const crudos = this.habilitacionConvenio?.mesesHabilitados || [];
    const salida: Array<{ gestion: number; mes: number; label: string; clave: string; yaSubida: boolean }> = [];
    for (const texto of crudos) {
      const partes = String(texto || '').trim().toLowerCase().split(/\s+/);
      const mesIdx = mesesNombres.indexOf(partes[0]);
      const gestion = Number(partes[1]);
      if (mesIdx < 0 || !Number.isFinite(gestion)) continue;
      const mes = mesIdx + 1;
      const clave = `${gestion}-${String(mes).padStart(2, '0')}`;
      const yaEnHistorial = this.misDeclaraciones.some(
        d =>
          Number(d.periodoGestion ?? d.pls_periodo_gestion) === gestion &&
          Number(d.periodoMes ?? d.pls_periodo_mes) === mes &&
          ['PRESENTADA', 'APROBADA', 'EN_REVISION'].includes(String(d.estado ?? d.pls_estado ?? '').toUpperCase())
      );
      salida.push({
        gestion,
        mes,
        label: `${this.nombreMes(mes)} ${gestion}`,
        clave,
        yaSubida: Boolean(this.mesesEndeudamientoSubidosLocal[clave] || yaEnHistorial)
      });
    }
    return salida;
  }

  get totalGanadoEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.totalGanado) || 0), 0).toFixed(2));
  }

  get totalAporteEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.aporte10) || 0), 0).toFixed(2));
  }

  get trabajadoresBajoSmnEndeudamiento() {
    return this.nominaEndeudamiento.filter(r => r.esMenorSmn);
  }

  get totalHaberBasicoEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.haberBasico) || 0), 0).toFixed(2));
  }

  get totalDiferenciaSmnEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.diferenciaSmn) || 0), 0).toFixed(2));
  }

  get totalAporteDiferenciaSmnEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.aporteDiferencia10) || 0), 0).toFixed(2));
  }

  get totalLiquidoEndeudamiento(): number {
    return Number(this.nominaEndeudamiento.reduce((s, r) => s + (Number(r.liquidoPagable) || 0), 0).toFixed(2));
  }

  seleccionarMesEndeudamiento(item: { gestion: number; mes: number; label: string }): void {
    if (!this.empresaActiva) return;
    this.periodoEndeudamientoActivo = { gestion: item.gestion, mes: item.mes, label: item.label };
    this.mensajeExitoEndeudamiento = '';
    this.cargandoNominaEndeudamiento = true;
    this.cotizacionesService.autogenerarPlanillaPortal(this.empresaActiva.id, item.gestion, item.mes).subscribe({
      next: resp => {
        this.cargandoNominaEndeudamiento = false;
        const lista = Array.isArray(resp?.trabajadores) ? resp.trabajadores : [];
        this.nominaEndeudamiento = lista.map((t: any, i: number) => {
          const fila = {
            nro: i + 1,
            ci: String(t.ci || ''),
            apellidosNombres: String(t.apellidosNombres || ''),
            sexo: String(t.sexo || 'V'),
            cargo: String(t.cargo || 'EMPLEADO'),
            fechaIngreso: String(t.fechaIngreso || ''),
            horasDia: Number(t.horasDia) || 8,
            diasPagados: Number(t.diasPagados) || 30,
            haberBasico: Number(t.haberBasico) || 0,
            bonoAntiguedad: Number(t.bonoAntiguedad) || 0,
            bonoProduccion: Number(t.bonoProduccion) || 0,
            subsidioFrontera: Number(t.subsidioFrontera) || 0,
            trabajoExtraordinario: Number(t.trabajoExtraordinario) || 0,
            pagoDominical: Number(t.pagoDominical) || 0,
            otrosBonos: Number(t.otrosBonos) || 0,
            totalGanado: 0,
            afp: 0,
            rcIva: Number(t.rcIva) || 0,
            otrosDescuentos: Number(t.otrosDescuentos) || 0,
            liquidoPagable: 0,
            esMenorSmn: false,
            diferenciaSmn: 0,
            aporteGeneral10: 0,
            aporteDiferencia10: 0,
            aporte10: 0
          };
          this.recalcularFilaEndeudamiento(fila);
          return fila;
        });
      },
      error: () => {
        this.cargandoNominaEndeudamiento = false;
        this.nominaEndeudamiento = [];
      }
    });
  }

  recalcularFilaEndeudamiento(fila: PortalEmpleadorPage['nominaEndeudamiento'][number]): void {
    const hb = Math.max(0, Number(fila.haberBasico) || 0);
    const bAnt = Math.max(0, Number(fila.bonoAntiguedad) || 0);
    const bProd = Math.max(0, Number(fila.bonoProduccion) || 0);
    const sFron = Math.max(0, Number(fila.subsidioFrontera) || 0);
    const hExt = Math.max(0, Number(fila.trabajoExtraordinario) || 0);
    const dom = Math.max(0, Number(fila.pagoDominical) || 0);
    const otros = Math.max(0, Number(fila.otrosBonos) || 0);
    const tg = Number((hb + bAnt + bProd + sFron + hExt + dom + otros).toFixed(2));
    const afp = Number((tg * 0.1271).toFixed(2));
    const rcIva = Math.max(0, Number(fila.rcIva) || 0);
    const oDesc = Math.max(0, Number(fila.otrosDescuentos) || 0);
    const liq = Number(Math.max(0, tg - afp - rcIva - oDesc).toFixed(2));
    const esMenor = hb < 3300;
    const difSmn = esMenor ? Number(Math.max(0, 3300 - hb).toFixed(2)) : 0;
    const apGen = Number((tg * 0.10).toFixed(2));
    const apDif = Number((difSmn * 0.10).toFixed(2));

    fila.haberBasico = hb;
    fila.bonoAntiguedad = bAnt;
    fila.bonoProduccion = bProd;
    fila.subsidioFrontera = sFron;
    fila.trabajoExtraordinario = hExt;
    fila.pagoDominical = dom;
    fila.otrosBonos = otros;
    fila.totalGanado = tg;
    fila.afp = afp;
    fila.rcIva = rcIva;
    fila.otrosDescuentos = oDesc;
    fila.liquidoPagable = liq;
    fila.esMenorSmn = esMenor;
    fila.diferenciaSmn = difSmn;
    fila.aporteGeneral10 = apGen;
    fila.aporteDiferencia10 = apDif;
    fila.aporte10 = Number((apGen + apDif).toFixed(2));
  }

  enviarPlanillaEndeudamientoSinCot(): void {
    if (!this.empresaActiva || !this.periodoEndeudamientoActivo || this.nominaEndeudamiento.length === 0) return;
    this.enviandoPlanillaEndeudamiento = true;
    this.mensajeExitoEndeudamiento = '';
    const { gestion, mes, label } = this.periodoEndeudamientoActivo;
    this.cotizacionesService
      .subirPlanillaEndeudamientoPortal(this.empresaActiva.id, {
        periodoGestion: gestion,
        periodoMes: mes,
        trabajadores: this.nominaEndeudamiento.map(r => ({
          ci: r.ci,
          apellidosNombres: r.apellidosNombres,
          cargo: r.cargo,
          haberBasico: r.haberBasico,
          totalGanado: r.totalGanado
        }))
      })
      .subscribe({
        next: res => {
          this.enviandoPlanillaEndeudamiento = false;
          const clave = `${gestion}-${String(mes).padStart(2, '0')}`;
          this.mesesEndeudamientoSubidosLocal[clave] = true;
          this.mensajeExitoEndeudamiento =
            res?.mensaje ||
            `Planilla de ${label} subida correctamente (SIN FORM-COT-01). Acuda al funcionario de Cotizaciones para continuar con su Tabla de Amortización.`;
          this.cargarMisDeclaraciones();
          this.cargarPeriodosSugeridos(true);
        },
        error: err => {
          this.enviandoPlanillaEndeudamiento = false;
          this.mostrarAlerta(
            'No se pudo subir la planilla',
            err?.error?.error?.message || 'Verifique que la empresa esté habilitada por el funcionario.'
          );
        }
      });
  }

  get todasPlanillasEndeudamientoSubidas(): boolean {
    const lista = this.mesesEndeudamientoLista;
    return lista.length > 0 && lista.every(m => m.yaSubida);
  }

  private construirDatosPdfEndeudamiento(
    gestion: number,
    mes: number,
    filas: PortalEmpleadorPage['nominaEndeudamiento']
  ): DatosDocumentosPortalPdf {
    const emp = this.empresaActiva!;
    const trabajadores: TrabajadorPdfItem[] = filas.map(f => ({
      ci: f.ci,
      apellidosNombres: f.apellidosNombres,
      sexo: f.sexo || 'V',
      cargo: f.cargo || 'EMPLEADO',
      fechaIngreso: f.fechaIngreso || '',
      horasDia: f.horasDia || 8,
      diasPagados: f.diasPagados || 30,
      haberBasico: f.haberBasico,
      bonoAntiguedad: f.bonoAntiguedad,
      bonoProduccion: f.bonoProduccion,
      subsidioFrontera: f.subsidioFrontera,
      trabajoExtraordinario: f.trabajoExtraordinario,
      pagoDominical: f.pagoDominical,
      otrosBonos: f.otrosBonos,
      totalGanado: f.totalGanado,
      afp: f.afp,
      rcIva: f.rcIva,
      otrosDescuentos: f.otrosDescuentos,
      totalDescuentos: Number((f.afp + f.rcIva + f.otrosDescuentos).toFixed(2)),
      liquidoPagable: f.liquidoPagable,
      tipoPersonal: 'PERMANENTE',
      esMenorSmn: f.esMenorSmn,
      diferenciaSmn: f.diferenciaSmn,
      aporteDiferencia10: f.aporteDiferencia10,
      aporteTotalTrabajador: f.aporte10
    }));
    const bajoSmn = trabajadores.filter(t => t.esMenorSmn);
    const totalHb = Number(trabajadores.reduce((s, t) => s + t.haberBasico, 0).toFixed(2));
    const totalBAnt = Number(trabajadores.reduce((s, t) => s + t.bonoAntiguedad, 0).toFixed(2));
    const totalOtros = Number(trabajadores.reduce((s, t) => s + t.otrosBonos, 0).toFixed(2));
    const totalGanado = Number(trabajadores.reduce((s, t) => s + t.totalGanado, 0).toFixed(2));
    const totalDifSmn = Number(trabajadores.reduce((s, t) => s + t.diferenciaSmn, 0).toFixed(2));
    const totalAfp = Number(trabajadores.reduce((s, t) => s + t.afp, 0).toFixed(2));
    const totalLiq = Number(trabajadores.reduce((s, t) => s + t.liquidoPagable, 0).toFixed(2));
    const totalAporte = Number(trabajadores.reduce((s, t) => s + t.aporteTotalTrabajador, 0).toFixed(2));
    const nombreMes = this.nombreMes(mes).toUpperCase();

    return {
      codigoTramiteCut: `ENDEUD-${gestion}-${String(mes).padStart(2, '0')}`,
      gestion,
      mes,
      nombreMes,
      fechaDeclaracionTexto: new Date().toLocaleDateString('es-BO'),
      empresa: {
        razonSocial: emp.razonSocial,
        numeroPatronal: emp.numeroPatronal,
        nit: emp.nit,
        tipoEmpresa: emp.sector || 'PRIVADA',
        email: emp.email || '',
        telefono: emp.telefono || '',
        zona: emp.direccion || ''
      },
      representanteLegal: {
        nombre: emp.representanteLegal || emp.razonSocial,
        ci: emp.ciRepresentante || ''
      },
      tipoTramiteCot01: 'PLANILLA ENDEUDAMIENTO (COT-01 BLOQUEADO)',
      smnVigente: 3300,
      trabajadores,
      trabajadoresBajoSmn: bajoSmn,
      totales: {
        totalHaberBasico: totalHb,
        totalBonoAntiguedad: totalBAnt,
        totalOtrosBonos: totalOtros,
        totalGanadoGlobal: totalGanado,
        totalDiferenciaSmn: totalDifSmn,
        subtotalPlanillaDiferencia: Number((totalGanado + totalDifSmn).toFixed(2)),
        totalAfp1271: totalAfp,
        totalDescuentosGlobal: totalAfp,
        totalLiquidoPagable: totalLiq,
        totalConsolidadoAporte: totalAporte
      },
      seccionC: {
        permanentes: { nro: trabajadores.length, totalPlanilla: totalGanado, importe: Number((totalGanado * 0.1).toFixed(2)) },
        eventuales: { nro: 0, totalPlanilla: 0, importe: 0 },
        rentistas: { nro: 0, totalPlanilla: 0, importe: 0 },
        voluntarios: { nro: 0, totalPlanilla: 0, importe: 0 },
        diferenciaSmn: { nro: bajoSmn.length, totalPlanilla: totalDifSmn, importe: Number((totalDifSmn * 0.1).toFixed(2)) },
        totalCotizaciones: { nro: trabajadores.length, totalPlanilla: Number((totalGanado + totalDifSmn).toFixed(2)), importe: totalAporte }
      },
      mora: {
        esPeriodoEnMora: true,
        regionalMora: 'LA PAZ',
        fechaObligacionFormal: '',
        fechaPago: new Date().toISOString().slice(0, 10),
        fechaAnteriorPago: '',
        diasRetraso: 0,
        tasaInteresAnual: 9.99,
        ufvFechaObligacion: null,
        ufvFechaAnteriorPago: null,
        factorUfv: 1,
        aporteBase: totalAporte,
        aporteActualizado: totalAporte,
        actualizacionUfv: 0,
        intereses: 0,
        multa10Interes: 0,
        cotizacionUltimaActualizada: 0,
        multa1PorcientoPlazo: 0,
        totalRecargos: 0,
        totalLiquidacion: totalAporte
      },
      importeTotalACancelar: totalAporte,
      importeTotalEnLetras: numeroALetras(totalAporte)
    };
  }

  private async obtenerFilasMesEndeudamiento(gestion: number, mes: number): Promise<PortalEmpleadorPage['nominaEndeudamiento']> {
    if (
      this.periodoEndeudamientoActivo &&
      this.periodoEndeudamientoActivo.gestion === gestion &&
      this.periodoEndeudamientoActivo.mes === mes &&
      this.nominaEndeudamiento.length > 0
    ) {
      return this.nominaEndeudamiento;
    }
    if (!this.empresaActiva) return [];
    const resp = await new Promise<any>(resolve => {
      this.cotizacionesService.autogenerarPlanillaPortal(this.empresaActiva!.id, gestion, mes).subscribe({
        next: r => resolve(r),
        error: () => resolve(null)
      });
    });
    const lista = Array.isArray(resp?.trabajadores) ? resp.trabajadores : [];
    return lista.map((t: any, i: number) => {
      const fila = {
        nro: i + 1,
        ci: String(t.ci || ''),
        apellidosNombres: String(t.apellidosNombres || ''),
        sexo: String(t.sexo || 'V'),
        cargo: String(t.cargo || 'EMPLEADO'),
        fechaIngreso: String(t.fechaIngreso || ''),
        horasDia: Number(t.horasDia) || 8,
        diasPagados: Number(t.diasPagados) || 30,
        haberBasico: Number(t.haberBasico) || 0,
        bonoAntiguedad: Number(t.bonoAntiguedad) || 0,
        bonoProduccion: Number(t.bonoProduccion) || 0,
        subsidioFrontera: Number(t.subsidioFrontera) || 0,
        trabajoExtraordinario: Number(t.trabajoExtraordinario) || 0,
        pagoDominical: Number(t.pagoDominical) || 0,
        otrosBonos: Number(t.otrosBonos) || 0,
        totalGanado: 0,
        afp: 0,
        rcIva: Number(t.rcIva) || 0,
        otrosDescuentos: Number(t.otrosDescuentos) || 0,
        liquidoPagable: 0,
        esMenorSmn: false,
        diferenciaSmn: 0,
        aporteGeneral10: 0,
        aporteDiferencia10: 0,
        aporte10: 0
      };
      this.recalcularFilaEndeudamiento(fila);
      return fila;
    });
  }

  async imprimirPlanillaEndeudamientoPdf(item?: { gestion: number; mes: number; label: string }): Promise<void> {
    if (!this.empresaActiva || this.imprimiendoPlanillaEndeudamiento) return;
    const objetivo = item || this.periodoEndeudamientoActivo;
    if (!objetivo) return;
    this.imprimiendoPlanillaEndeudamiento = true;
    try {
      const filas = await this.obtenerFilasMesEndeudamiento(objetivo.gestion, objetivo.mes);
      const datos = this.construirDatosPdfEndeudamiento(objetivo.gestion, objetivo.mes, filas);
      const { doc, nombreArchivo } = await this.pdfDocumentosService.construirDocumento('PLANILLA_SUELDOS', datos);
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const ventana = window.open(url, '_blank');
      if (!ventana) {
        const a = document.createElement('a');
        a.href = url;
        a.download = nombreArchivo;
        a.click();
      }
      this.mostrarToast(`Planilla lista para imprimir: ${objetivo.label}`);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      this.mostrarAlerta('Error al generar PDF', 'No se pudo generar la Planilla de Sueldos para imprimir.');
    } finally {
      this.imprimiendoPlanillaEndeudamiento = false;
    }
  }

  async descargarTodasPlanillasEndeudamientoPdf(): Promise<void> {
    if (!this.empresaActiva || this.imprimiendoPlanillaEndeudamiento) return;
    const lista = this.mesesEndeudamientoLista;
    if (!lista.length) return;
    this.imprimiendoPlanillaEndeudamiento = true;
    try {
      for (const item of lista) {
        const filas = await this.obtenerFilasMesEndeudamiento(item.gestion, item.mes);
        const datos = this.construirDatosPdfEndeudamiento(item.gestion, item.mes, filas);
        if (datos.codigoTramiteCut && !datos.codigoTramiteCut.startsWith('BORRADOR')) {
          const respuesta = await firstValueFrom(this.emisionDocumental.portal(datos.codigoTramiteCut, 'PLANILLA_SUELDOS'));
          const archivo = this.emisionDocumental.archivo(respuesta, `Planilla_${item.gestion}_${item.mes}.pdf`);
          this.emisionDocumental.descargar(archivo.blob, archivo.nombre);
        } else {
          const { doc, nombreArchivo } = await this.pdfDocumentosService.construirDocumento('PLANILLA_SUELDOS', datos);
          this.pdfDocumentosService.marcarPrevisualizacion(doc);
          this.emisionDocumental.descargar(doc.output('blob'), nombreArchivo);
        }
      }
      this.mostrarToast(`Se descargaron ${lista.length} Planilla(s) de Sueldos oficiales (sin COT-01).`);
    } catch {
      this.mostrarAlerta('Error al descargar PDFs', 'No se pudieron descargar todas las planillas.');
    } finally {
      this.imprimiendoPlanillaEndeudamiento = false;
    }
  }

  abrirDocumentosUltimaPlanillaConvenio(): void {
    const ult = this.senalConvenioPortal?.ultimaPlanillaPresentada;
    this.abrirVistaDashboard('historial');
    if (!ult) return;
    const encontrada = this.misDeclaraciones.find(
      d =>
        Number(d.periodoGestion ?? d.pls_periodo_gestion) === Number(ult.periodoGestion) &&
        Number(d.periodoMes ?? d.pls_periodo_mes) === Number(ult.periodoMes)
    );
    if (encontrada) {
      this.abrirDocumentosHistorial(encontrada);
    }
  }

  // --- Auxiliares UI ---

  nombreMes(num: number): string {
    const m = this.meses.find((item) => item.valor === num);
    return m ? m.nombre : `Mes ${num}`;
  }

  async mostrarAlerta(header: string, message: string): Promise<void> {
    const alert = await this.alertCtrl.create({
      cssClass: 'portal-alerta',
      header,
      message,
      buttons: ['Entendido']
    });
    await alert.present();
  }

  async mostrarToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      cssClass: 'portal-aviso',
      message,
      duration: 3500,
      position: 'bottom'
    });
    await toast.present();
  }
}
