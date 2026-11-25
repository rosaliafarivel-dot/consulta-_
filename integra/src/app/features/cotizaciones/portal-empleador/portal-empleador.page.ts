import { Component, OnInit, OnDestroy, inject, HostListener, ElementRef, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ThemeService } from '../../../core/services/theme.service';
import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Router } from '@angular/router';
import {
  CotizacionesService,
  DiagnosticoPeriodosPortal,
  PeriodoSugeridoPortal
} from '../../../core/services/cotizaciones.service';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { numeroALetras } from '../../../core/utils/numero-a-letras.util';
import { PrevisualizacionMoraPortal, ResultadoMoraPortal } from '../../../core/models/liquidacion-portal.model';
import { Subscription } from 'rxjs';
import {
  DatosDocumentosPortalPdf,
  DocumentoPortalPdfItem,
  PortalDocumentosPdfService,
  TipoDocumentoPortalPdf,
  TrabajadorPdfItem,
} from './services/portal-documentos-pdf.service';

export interface EmpresaPortal {
  emp_id: number;
  id: number;
  razonSocial: string;
  nit: string;
  numeroPatronal: string;
  tipoEmpleador?: string;
  direccion?: string;
  telefono?: string;
  sector?: string;
  email?: string;
  representanteLegal?: string;
  ciRepresentante?: string;
  debeCambiarPassword?: boolean;
}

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
  esMenorSmn?: boolean;
  diferenciaSmn?: number;
  aporteGeneral10?: number;
  aporteDiferencia10?: number;
  aporteTotalTrabajador?: number;
  condicionLegal?: string;
}

@Component({
  standalone: false,
  selector: 'app-portal-empleador',
  templateUrl: './portal-empleador.page.html',
  styleUrls: [
    './portal-empleador.page.scss',
    './portal-empleador.forms.scss',
    './portal-empleador.documents.scss',
    './portal-empleador.responsive.scss',
    './portal-empleador.liquidacion.scss'
  ]
})
export class PortalEmpleadorPage implements OnInit, OnDestroy {
  @HostListener('window:portal-sesion-expirada') sesionExpirada(): void { this.cerrarSesion(); this.mostrarAlerta('Sesión finalizada', 'Inicie sesión nuevamente con sus credenciales patronales.'); }
  private readonly tiempoRealPortal = inject(TiempoRealPlanillasService);
  private canalPortal?: Subscription;
  conectadoPortal = false;
  versionPortal = 0;
  private clavePresentacion = '';
  errorDeclaraciones = '';
  private consultaHistorial?: Subscription;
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
  vistaDashboard: 'inicio' | 'asistente' | 'historial' = 'inicio';
  pasoActual: 1 | 2 | 3 | 4 = 1;

  // Acceso Patronal
  patronalInput: string = '';
  razonSocialInput: string = 'Empresa Minera Nacional S.A.';
  nitInput: string = '1023456789';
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
  private readonly sanitizer = inject(DomSanitizer);

  visorPdfPortal: {
    abierto: boolean;
    tipo: TipoDocumentoPortalPdf;
    titulo: string;
    nombreArchivo: string;
    desdeHistorial: boolean;
    blobUrl: string;
    urlSegura: SafeResourceUrl;
  } | null = null;

  ngOnDestroy(): void {
    this.cerrarPrevisualizacionPdf();
    this.consultaDocumentosHistorial?.unsubscribe();
    this.canalPortal?.unsubscribe(); this.consultaHistorial?.unsubscribe();
    this.consultaMora?.unsubscribe();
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
  declaracionFinalizada: any = null;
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
    return this.normalizarTipoEmpresaTexto(
      this.empresaActiva?.tipoEmpleador || this.empresaActiva?.sector
    );
  }

  normalizarTipoEmpresaTexto(raw?: string | null): string {
    const limpio = String(raw || 'PRIVADO')
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (limpio.startsWith('PUBL')) return 'PÚBLICA';
    if (limpio.startsWith('PRIV')) return 'PRIVADA';
    return 'OTROS';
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
  botonDocumentosHistorial?: HTMLButtonElement;
  @ViewChild('panelDocumentosHistorial') private panelDocumentosHistorial?: ElementRef<HTMLElement>;
  private consultaDocumentosHistorial?: Subscription;

  readonly SMN_VIGENTE = 3300.0;
  private readonly cotizacionesService = inject(CotizacionesService);
  private readonly router = inject(Router);
  private readonly alertCtrl = inject(AlertController);
  private readonly loadingCtrl = inject(LoadingController);
  private readonly toastCtrl = inject(ToastController);
  private readonly pdfDocumentosService = inject(PortalDocumentosPdfService);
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
        this.empresaActiva = parsed.empresa;
        this.tokenPortal = parsed.token;
        this.sincronizarRepresentanteLegal();
        if (this.empresaActiva?.debeCambiarPassword) {
          this.pantalla = 'cambio-password';
        } else {
          this.pantalla = 'dashboard';
          this.vistaDashboard = 'inicio';
          this.cargarMisDeclaraciones();
          this.cargarPeriodosSugeridos();
          this.iniciarTiempoReal();
          this.autogenerarPlanillaDigital();
        }
      } catch {
        this.cerrarSesion();
      }
    }
  }

  // --- Autenticación Patronal ---

  mostrarDemo = false;

  accesoRapidoDemo(patronal: string, contrasena: string = '12345678'): void {
    this.patronalInput = patronal;
    this.passwordInput = contrasena;
    this.ingresarConCredenciales();
  }

  ingresarConCredenciales(): void {
    if (!this.passwordInput) {
      this.mostrarAlerta('Contraseña requerida', 'Ingrese su contraseña patronal.');
      return;
    }
    if (!this.patronalInput && !this.nitInput) {
      this.mostrarAlerta('Dato Requerido', 'Por favor ingrese su Número Patronal CSC o NIT.');
      return;
    }

    this.cargandoLogin = true;
    this.cotizacionesService
      .autenticarPortal({
        numeroPatronal: this.patronalInput,
        nit: this.nitInput,
        razonSocial: this.razonSocialInput,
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

  establecerSesion(data: { token: string; empresa: any; debeCambiarPassword?: boolean }): void {
    this.tokenPortal = data.token;
    this.empresaActiva = data.empresa;
    this.sincronizarRepresentanteLegal();
    if (this.empresaActiva && data.debeCambiarPassword !== undefined) {
      this.empresaActiva.debeCambiarPassword = data.debeCambiarPassword;
    }

    sessionStorage.setItem('integra_portal_empleador', JSON.stringify({
      token: this.tokenPortal,
      empresa: this.empresaActiva
    }));

    if (this.empresaActiva?.debeCambiarPassword) {
      this.pantalla = 'cambio-password';
      this.passwordActual = this.passwordInput;
      this.passwordNuevo = '';
      this.passwordConfirmar = '';
      this.mostrarToast('Por seguridad, debe actualizar su contraseña inicial antes de ingresar.');
    } else {
      this.pantalla = 'dashboard';
      this.vistaDashboard = 'inicio';
      this.cargarMisDeclaraciones();
      this.cargarPeriodosSugeridos();
      this.iniciarTiempoReal();
      this.autogenerarPlanillaDigital();
      this.mostrarToast(`Bienvenido al Portal Patronal: ${this.empresaActiva?.razonSocial}`);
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
        },
        error: () => {
          this.cargandoCambioPassword = false;
          this.mostrarAlerta('Contraseña no actualizada', 'Compruebe su contraseña actual y la conexión. No se ha habilitado el acceso.');
        }
      });
  }

  cerrarSesion(): void {
    this.canalPortal?.unsubscribe(); this.consultaHistorial?.unsubscribe(); this.misDeclaraciones = []; this.clavePresentacion = ''; this.conectadoPortal = false;
    this.consultaMora?.unsubscribe();
    clearTimeout(this.temporizadorMora);
    this.versionConsulta++;
    this.claveLiquidacion = '';
    this.liquidacionDisponible = false;
    this.previsualizacionMora = null;
    sessionStorage.removeItem('integra_portal_empleador');
    this.empresaActiva = null;
    this.tokenPortal = null;
    this.pantalla = 'login';
    this.vistaDashboard = 'inicio';
    this.pasoActual = 1;
    this.diagnosticoPeriodos = null;
    this.cargandoPeriodos = false;
    this.mostrarTodosPeriodos = false;
    this.declaracionFinalizada = null;
    this.codigoTramiteCut = '';
  }

  abrirVistaDashboard(vista: 'inicio' | 'asistente' | 'historial'): void {
    this.vistaDashboard = vista;
    this.menuMovilAbierto = false;
    this.consultaDocumentosHistorial?.unsubscribe();
    this.botonDocumentosHistorial = undefined;
    this.documentoHistorialSeleccionado = null;
    if (vista === 'asistente') {
      if (this.declaracionFinalizada) {
        this.pasoActual = 1;
        this.declaracionFinalizada = null;
        this.codigoTramiteCut = '';
        this.cargarPeriodosSugeridos();
      } else if (this.empresaActiva && !this.diagnosticoPeriodos) {
        this.cargarPeriodosSugeridos();
      } else if (this.trabajadoresGrilla.length === 0) {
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

  // --- Navegación del Asistente en 4 Pasos ---

  irAPaso(paso: 1 | 2 | 3 | 4): void {
    if (paso > 1 && !this.esPeriodoActualDeclarable()) {
      const msg =
        this.diagnosticoPeriodos?.sinPendientes
          ? 'Su empresa se encuentra al día hasta el período actual. No tiene declaraciones pendientes.'
          : this.periodoSeleccionadoInfo()?.motivoBloqueo || 'Seleccione el período habilitado por correlatividad antes de continuar.';
      this.mostrarAlerta('Período no habilitado', msg);
      return;
    }
    if (paso === 2 && this.trabajadoresGrilla.length === 0) {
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
    this.pasoActual = paso;
  }

  onPeriodoChange(): void {
    if (this.empresaActiva) {
      this.autogenerarPlanillaDigital();
      this.inicializarHojaMora();
    }
  }

  cargarPeriodosSugeridos(preservarPeriodoEnPantalla = false): void {
    if (!this.empresaActiva) return;
    if (!this.cotizacionesService.obtenerPeriodosSugeridosPortal) {
      if (!preservarPeriodoEnPantalla) this.autogenerarPlanillaDigital();
      return;
    }

    this.cargandoPeriodos = true;
    this.cotizacionesService.obtenerPeriodosSugeridosPortal(this.empresaActiva.id).subscribe({
      next: (diag) => {
        this.cargandoPeriodos = false;
        this.diagnosticoPeriodos = diag;
        this.mostrarTodosPeriodos = false;
        if (preservarPeriodoEnPantalla) return;
        if (diag?.periodoSugerido) {
          this.gestion = diag.periodoSugerido.gestion;
          this.mes = diag.periodoSugerido.mes;
          this.onPeriodoChange();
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
    return lista.slice(0, 6);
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
    return info ? info.habilitado : true;
  }

  seleccionarPeriodoGuiado(item: PeriodoSugeridoPortal): void {
    if (!item.habilitado) {
      this.mostrarAlerta('Período bloqueado', item.motivoBloqueo || 'Por correlatividad, debe regularizar primero el período sugerido.');
      return;
    }
    this.gestion = item.gestion;
    this.mes = item.mes;
    this.pasoActual = 1;
    this.declaracionFinalizada = null;
    this.codigoTramiteCut = '';
    this.onPeriodoChange();
  }

  corregirDeclaracionDesdeHistorial(dec: any): void {
    const gestionObj = Number(dec.periodoGestion ?? dec.pls_periodo_gestion);
    const mesObj = Number(dec.periodoMes ?? dec.pls_periodo_mes);
    if (!gestionObj || !mesObj) return;
    this.vistaDashboard = 'asistente';
    this.menuMovilAbierto = false;
    this.pasoActual = 1;
    this.declaracionFinalizada = null;
    this.codigoTramiteCut = '';
    this.gestion = gestionObj;
    this.mes = mesObj;
    this.onPeriodoChange();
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
    this.cotizacionesService
      .autogenerarPlanillaPortal(this.empresaActiva.id, this.gestion, this.mes)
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

    // 2. Fecha de pago: por defecto hoy si no se ha fijado
    if (!this.fechaPagoMora) {
      this.fechaPagoMora = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }

    // 3. Día anterior a la fecha de pago
    this.actualizarFechaAnteriorPago();

    // 5. La base de la última planilla presentada anterior (o Bs 0,00 si no existe) la calcula el servidor
    this.salarioCotizableUltimaPlanilla = 0;
    this.cotizacionUltimaPlanilla = 0;
    this.cotizacionUltimaActualizada = 0;

    this.recalcularHojaMora();
  }

  actualizarFechaAnteriorPago(): void {
    if (!this.fechaPagoMora) return;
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

  onFechaPagoMoraChange(): void {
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
      tasaInteresAnualMora: this.tasaInteresAnualMora,
      salarioCotizableUltimaPlanilla: this.salarioCotizableUltimaPlanilla,
      gastosJudicialesMora: this.gastosJudicialesMora,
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

      // 1. Total Ganado (suma de componentes 1 a 7)
      const tg = Number((hb + bAnt + bProd + sFron + tExt + pDom + oBon).toFixed(2));
      t.totalGanado = tg;

      // Descuentos de Ley (Afp Gestora 12.71%, RC-IVA, Otros)
      const afp = Number((tg * 0.1271).toFixed(2));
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

      // 3. Regla SMN (3.300 Bs) y Nivelación (R.A. ASUSS 035/2026)
      if (tg < this.SMN_VIGENTE && t.tipoPersonal !== 'RENTISTA') {
        t.esMenorSmn = true;
        const dif = Number((this.SMN_VIGENTE - tg).toFixed(2));
        const apDif = Number((dif * 0.10).toFixed(2));
        t.diferenciaSmn = dif;
        t.aporteDiferencia10 = apDif;
        t.aporteTotalTrabajador = Number((apBase + apDif).toFixed(2));
        this.trabajadoresBajoSmnLista.push(t);

        totDiferenciaSmn += dif;
        totAporteDif10 += apDif;
      } else {
        t.esMenorSmn = false;
        t.diferenciaSmn = 0;
        t.aporteDiferencia10 = 0;
        t.aporteTotalTrabajador = apBase;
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

  // --- Paso 3: Declaración Final & Emisión CUT ---

  declararPlanilla(): void {
    if (!this.empresaActiva) return;
    this.recalcularEnVivo();

    if (this.trabajadoresGrilla.length === 0) {
      this.mostrarAlerta('Planilla Vacía', 'Debe contar con al menos un trabajador para declarar.');
      return;
    }

    if (!this.liquidacionDisponible || this.cargandoUfv) {
      this.mostrarAlerta('Liquidación pendiente', 'Se necesitan los valores UFV oficiales para confirmar.');
      return;
    }
    this.declarandoEnLinea = true;
    this.clavePresentacion ||= crypto.randomUUID();
    const payload = {
      presentar: true, claveOperacion: this.clavePresentacion, versionPortal: this.versionPortal,
      gestion: this.gestion,
      mes: this.mes,
      periodoGestion: this.gestion,
      periodoMes: this.mes,
      smnVigente: this.SMN_VIGENTE,
      fechaPago: this.fechaPagoMora,
      tasaInteresAnualMora: this.tasaInteresAnualMora,
      salarioCotizableUltimaPlanilla: this.salarioCotizableUltimaPlanilla,
      gastosJudicialesMora: this.gastosJudicialesMora,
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
      seccionC: this.seccionC,
      seccionD: this.seccionD,
      importeTotalACancelar: this.importeTotalACancelar,
      importeTotalEnLetras: this.importeTotalEnLetras,
      representanteLegal: {
        nombre: this.nombreRepresentanteLegal,
        ci: this.ciRepresentanteLegal,
      },
      trabajadores: this.trabajadoresGrilla.map(t => ({
        ciTrabajador: t.ci,
        nombreTrabajador: t.apellidosNombres,
        cargo: t.cargo,
        paisNacionalidad: t.paisNacionalidad, fechaNacimiento: t.fechaNacimiento, fechaIngreso: t.fechaIngreso, horasDia: t.horasDia, rcIva: t.rcIva, otrosDescuentos: t.otrosDescuentos,
        sexo: t.sexo,
        tipoPersonal: t.tipoPersonal || 'PERMANENTE',
        diasPagados: t.diasPagados,
        haberBasico: t.haberBasico,
        bonoAntiguedad: t.bonoAntiguedad,
        bonoProduccion: t.bonoProduccion,
        subsidioFrontera: t.subsidioFrontera,
        trabajoExtraordinario: t.trabajoExtraordinario,
        pagoDominical: t.pagoDominical,
        otrosBonos: t.otrosBonos,
        totalGanado: t.totalGanado,
        esMenorSmn: t.esMenorSmn,
        diferenciaSmn: t.diferenciaSmn,
        aporteGeneral10: t.aporteGeneral10,
        aporteDiferencia10: t.aporteDiferencia10,
        aporteTotalTrabajador: t.aporteTotalTrabajador,
      }))
    };

    this.cotizacionesService
      .declararEnLineaPortal(this.empresaActiva.id, payload)
      .subscribe({
        next: (res) => {
          this.declarandoEnLinea = false;
          if (!res.codigoTramite || !res.liquidacion?.resultado) {
            this.mostrarAlerta('Confirmación incompleta', 'El servidor no devolvió el CUT y la liquidación verificada. Consulte el historial antes de volver a declarar.');
            return;
          }
          if (res.liquidacion?.resultado) this.aplicarResultadoMora(res.liquidacion.resultado);
          this.declaracionFinalizada = res; this.versionPortal = res.versionPortal; this.clavePresentacion = '';
          this.previsualizacionMora = res.liquidacion;
          if (res.liquidacion.fechaObligacionFormal) {
            this.fechaObligacionFormalMora = res.liquidacion.fechaObligacionFormal;
            this.fechaLimitePresentacion = new Date(res.liquidacion.fechaObligacionFormal + 'T00:00:00');
          }
          this.ufvFechaObligacion = res.liquidacion.ufvObligacion?.valor ?? null;
          this.ufvFechaAnteriorPago = res.liquidacion.ufvPago?.valor ?? null;
          this.codigoTramiteCut = res.codigoTramite;
          this.mostrarToast(`FORM. COT. 01 Presentado con Éxito. Número de Trámite (NTC): ${this.codigoTramiteCut}`);
          this.cargarMisDeclaraciones();
          this.cargarPeriodosSugeridos(true);
          this.iniciarTiempoReal();
        },
        error: err => {
          this.declarandoEnLinea = false;
          this.mostrarAlerta('Declaración no registrada', err.error?.error?.message || 'No se pudo confirmar la declaración. Intente nuevamente.');
        }
      });
  }

  descargarPdf(): void {
    if (!this.liquidacionDisponible) return;
    window.print();
  }

  imprimirHojaMora(): void {
    if (!this.liquidacionDisponible) return;
    window.print();
  }

  get documentosDescargaPaso4(): DocumentoPortalPdfItem[] {
    if (!this.empresaActiva || !this.codigoTramiteCut) return [];
    return this.pdfDocumentosService.obtenerDocumentosDisponibles(this.construirDatosPdfActual());
  }

  get documentosDescargaHistorial(): DocumentoPortalPdfItem[] {
    if (!this.documentoHistorialSeleccionado) return [];
    return this.pdfDocumentosService.obtenerDocumentosDisponibles(this.documentoHistorialSeleccionado);
  }

  async descargarDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false): Promise<void> {
    const datos = desdeHistorial
      ? this.documentoHistorialSeleccionado
      : this.construirDatosPdfActual();
    if (!datos || this.generandoPdf) return;
    this.generandoPdf = true;
    try {
      const archivo = await this.pdfDocumentosService.descargarDocumento(tipo, datos);
      this.mostrarToast(`PDF descargado: ${archivo}`);
    } catch {
      this.mostrarAlerta('Error al generar PDF', 'No se pudo generar el documento PDF. Puede utilizar "Imprimir todo" como alternativa.');
    } finally {
      this.generandoPdf = false;
    }
  }

  async previsualizarDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false): Promise<void> {
    const datos = desdeHistorial
      ? this.documentoHistorialSeleccionado
      : this.construirDatosPdfActual();
    if (!datos || this.generandoPdf) return;
    this.generandoPdf = true;
    try {
      const { doc, nombreArchivo } = await this.pdfDocumentosService.construirDocumento(tipo, datos);
      this.cerrarPrevisualizacionPdf();
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const item = this.pdfDocumentosService.obtenerDocumentosDisponibles(datos).find(d => d.tipo === tipo);
      this.visorPdfPortal = {
        abierto: true,
        tipo,
        titulo: item?.etiqueta ? item.etiqueta.replace(/^Descargar\s+/i, 'Previsualización: ') : `Previsualización PDF (${nombreArchivo})`,
        nombreArchivo,
        desdeHistorial,
        blobUrl,
        urlSegura: this.sanitizer.bypassSecurityTrustResourceUrl(blobUrl),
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
    this.declaracionFinalizada = null;
    this.codigoTramiteCut = '';
    this.pasoActual = 1;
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
      'OBSERVADA',
      'RECHAZADA',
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

  async imprimirDocumentoPdf(tipo: TipoDocumentoPortalPdf, desdeHistorial = false): Promise<void> {
    const datos = desdeHistorial
      ? this.documentoHistorialSeleccionado
      : this.construirDatosPdfActual();
    if (!datos || this.generandoPdf) return;
    this.generandoPdf = true;
    try {
      const { doc } = await this.pdfDocumentosService.construirDocumento(tipo, datos);
      if (typeof (doc as any).autoPrint === 'function') {
        (doc as any).autoPrint();
      }
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = blobUrl;
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            window.open(blobUrl, '_blank');
          }
          setTimeout(() => {
            iframe.remove();
            URL.revokeObjectURL(blobUrl);
          }, 60000);
        }, 150);
      };
      document.body.appendChild(iframe);
    } catch {
      this.mostrarAlerta('Error al imprimir PDF', 'No se pudo preparar el documento para impresión. Puede descargarlo o usar "Imprimir todo".');
    } finally {
      this.generandoPdf = false;
    }
  }

  imprimirTodoDesdeHistorial(): void {
    const doc = this.documentoHistorialSeleccionado;
    if (!doc) return;

    const respaldo = {
      gestion: this.gestion,
      mes: this.mes,
      codigoTramiteCut: this.codigoTramiteCut,
      fechaDeclaracionTexto: this.fechaDeclaracionTexto,
      empresaEmail: this.empresaEmail,
      empresaTelefono: this.empresaTelefono,
      empresaZona: this.empresaZona,
      empresaCalle: this.empresaCalle,
      empresaNro: this.empresaNro,
      nombreRepresentanteLegal: this.nombreRepresentanteLegal,
      ciRepresentanteLegal: this.ciRepresentanteLegal,
      tipoTramiteCot01: this.tipoTramiteCot01,
      formCot02Nro: this.formCot02Nro,
      formCot03Nro: this.formCot03Nro,
      formularioInspeccion: this.formularioInspeccion,
      trabajadoresGrilla: [...this.trabajadoresGrilla],
      trabajadoresBajoSmnLista: [...this.trabajadoresBajoSmnLista],
      totalesGrilla: { ...this.totalesGrilla },
      seccionC: JSON.parse(JSON.stringify(this.seccionC)),
      seccionD: JSON.parse(JSON.stringify(this.seccionD)),
      esPeriodoEnMora: this.esPeriodoEnMora,
      regionalMora: this.regionalMora,
      fechaObligacionFormalMora: this.fechaObligacionFormalMora,
      fechaPagoMora: this.fechaPagoMora,
      fechaAnteriorPagoMora: this.fechaAnteriorPagoMora,
      diasRetrasoMora: this.diasRetrasoMora,
      tasaInteresAnualMora: this.tasaInteresAnualMora,
      salarioCotizableUltimaPlanilla: this.salarioCotizableUltimaPlanilla,
      cotizacionUltimaPlanilla: this.cotizacionUltimaPlanilla,
      ufvFechaObligacion: this.ufvFechaObligacion,
      ufvFechaAnteriorPago: this.ufvFechaAnteriorPago,
      factorUfvMora: this.factorUfvMora,
      aporteBaseMora: this.aporteBaseMora,
      aporteActualizadoMora: this.aporteActualizadoMora,
      actualizacionMora: this.actualizacionMora,
      interesMora: this.interesMora,
      multa10InteresMora: this.multa10InteresMora,
      cotizacionUltimaActualizada: this.cotizacionUltimaActualizada,
      multa1PorcientoPlazoMora: this.multa1PorcientoPlazoMora,
      totalRecargosMora: this.totalRecargosMora,
      gastosJudicialesMora: this.gastosJudicialesMora,
      totalLiquidacionMora: this.totalLiquidacionMora,
      importeTotalACancelar: this.importeTotalACancelar,
      importeTotalEnLetras: this.importeTotalEnLetras,
      liquidacionDisponible: this.liquidacionDisponible,
    };

    this.gestion = doc.gestion;
    this.mes = doc.mes;
    this.codigoTramiteCut = doc.codigoTramiteCut;
    this.fechaDeclaracionTexto = doc.fechaDeclaracionTexto;
    this.empresaEmail = doc.empresa.email || this.empresaEmail;
    this.empresaTelefono = doc.empresa.telefono || this.empresaTelefono;
    this.empresaZona = doc.empresa.zona || this.empresaZona;
    this.empresaCalle = doc.empresa.calle || this.empresaCalle;
    this.empresaNro = doc.empresa.nro || this.empresaNro;
    this.nombreRepresentanteLegal = doc.representanteLegal.nombre;
    this.ciRepresentanteLegal = doc.representanteLegal.ci;
    this.tipoTramiteCot01 = (doc.tipoTramiteCot01 as any) || 'REGULAR';
    this.formCot02Nro = doc.formCot02Nro || '';
    this.formCot03Nro = doc.formCot03Nro || '';
    this.formularioInspeccion = doc.formularioInspeccion || '';
    this.trabajadoresGrilla = doc.trabajadores.map((t, i) => ({
      nro: i + 1,
      ci: t.ci,
      apellidosNombres: t.apellidosNombres,
      paisNacionalidad: t.paisNacionalidad || 'Bolivia',
      fechaNacimiento: t.fechaNacimiento || '',
      sexo: t.sexo || 'V',
      cargo: t.cargo,
      tipoPersonal: (t.tipoPersonal as any) || 'PERMANENTE',
      fechaIngreso: t.fechaIngreso || '',
      horasDia: t.horasDia ?? 8,
      diasPagados: t.diasPagados,
      haberBasico: t.haberBasico,
      bonoAntiguedad: t.bonoAntiguedad,
      bonoProduccion: t.bonoProduccion || 0,
      subsidioFrontera: t.subsidioFrontera || 0,
      trabajoExtraordinario: t.trabajoExtraordinario || 0,
      pagoDominical: t.pagoDominical || 0,
      otrosBonos: t.otrosBonos,
      totalGanado: t.totalGanado,
      afp: t.afp,
      rcIva: t.rcIva || 0,
      otrosDescuentos: t.otrosDescuentos || 0,
      totalDescuentos: t.totalDescuentos ?? t.afp,
      liquidoPagable: t.liquidoPagable,
      esMenorSmn: t.esMenorSmn,
      diferenciaSmn: t.diferenciaSmn,
      aporteDiferencia10: t.aporteDiferencia10,
      aporteTotalTrabajador: t.aporteTotalTrabajador,
    }));
    this.trabajadoresBajoSmnLista = this.trabajadoresGrilla.filter((t) => t.esMenorSmn);
    this.totalesGrilla = {
      ...this.totalesGrilla,
      totalTrabajadores: doc.trabajadores.length,
      trabajadoresBajoSmn: doc.trabajadoresBajoSmn.length,
      ...doc.totales,
      subtotalPlanillaGeneral: Number((doc.mora.aporteBase - doc.totales.subtotalPlanillaDiferencia).toFixed(2)),
    };
    this.esPeriodoEnMora = doc.mora.esPeriodoEnMora;
    this.regionalMora = doc.mora.regionalMora;
    this.fechaObligacionFormalMora = doc.mora.fechaObligacionFormal;
    this.fechaPagoMora = doc.mora.fechaPago;
    this.fechaAnteriorPagoMora = doc.mora.fechaAnteriorPago;
    this.diasRetrasoMora = doc.mora.diasRetraso;
    this.tasaInteresAnualMora = doc.mora.tasaInteresAnual;
    this.salarioCotizableUltimaPlanilla = doc.mora.salarioCotizableUltimaPlanilla ?? this.SMN_VIGENTE;
    this.cotizacionUltimaPlanilla = doc.mora.cotizacionUltimaPlanilla ?? 330;
    this.ufvFechaObligacion = doc.mora.ufvFechaObligacion;
    this.ufvFechaAnteriorPago = doc.mora.ufvFechaAnteriorPago;
    this.factorUfvMora = doc.mora.factorUfv;
    this.aporteBaseMora = doc.mora.aporteBase;
    this.aporteActualizadoMora = doc.mora.aporteActualizado;
    this.actualizacionMora = doc.mora.actualizacionUfv;
    this.interesMora = doc.mora.intereses;
    this.multa10InteresMora = doc.mora.multa10Interes;
    this.cotizacionUltimaActualizada = doc.mora.cotizacionUltimaActualizada;
    this.multa1PorcientoPlazoMora = doc.mora.multa1PorcientoPlazo;
    this.totalRecargosMora = doc.mora.totalRecargos;
    this.gastosJudicialesMora = doc.mora.gastosJudiciales || 0;
    this.totalLiquidacionMora = doc.mora.totalLiquidacion;
    this.seccionD = {
      actualizacionUfv: { cod: '09', importe: this.actualizacionMora },
      intereses: { cod: '10', importe: this.interesMora },
      multaInteres10: { cod: '11', importe: this.multa10InteresMora },
      multaPresentacionTardia: { cod: '12', importe: this.multa1PorcientoPlazoMora },
      totalRecargos: { cod: '13', importe: this.totalRecargosMora },
    };
    this.importeTotalACancelar = doc.importeTotalACancelar;
    this.importeTotalEnLetras = doc.importeTotalEnLetras;
    this.liquidacionDisponible = true;

    setTimeout(() => {
      window.print();
      Object.assign(this, respaldo);
    }, 50);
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
    this.documentoHistorialSeleccionado = null;
    this.botonDocumentosHistorial = boton;
    const mostrar = (datos: any) => {
      if (this.vistaDashboard !== 'historial') return;
      this.documentoHistorialSeleccionado = this.construirDatosPdfDesdeHistorial(datos);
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
    this.consultaDocumentosHistorial?.unsubscribe();
    this.documentoHistorialSeleccionado = null;
    this.botonDocumentosHistorial?.focus();
    this.botonDocumentosHistorial = undefined;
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
      totalGanado: Number(t.totalGanado) || 0,
      afp,
      rcIva,
      otrosDescuentos,
      totalDescuentos,
      liquidoPagable: Number(t.liquidoPagable) || 0,
      tipoPersonal: t.tipoPersonal || 'PERMANENTE',
      esMenorSmn: Boolean(t.esMenorSmn),
      diferenciaSmn: Number(t.diferenciaSmn) || 0,
      aporteDiferencia10: Number(t.aporteDiferencia10) || 0,
      aporteTotalTrabajador: Number(t.aporteTotalTrabajador) || 0,
    };
  }

  private construirDatosPdfActual(): DatosDocumentosPortalPdf {
    const emp = this.empresaActiva!;
    const cut = this.codigoTramiteVisible;
    const trabajadores = this.trabajadoresGrilla.map(t => this.mapTrabajadorPdf(t));

    return {
      codigoTramiteCut: cut,
      gestion: this.gestion,
      mes: this.mes,
      nombreMes: this.nombreMes(this.mes),
      fechaDeclaracionTexto: this.fechaDeclaracionTexto || this.fechaDeclaracion,
      empresa: {
        razonSocial: emp.razonSocial,
        numeroPatronal: emp.numeroPatronal,
        nit: emp.nit,
        tipoEmpresa: this.tipoEmpresaTexto,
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
      tipoTramiteCot01: this.tipoTramiteCot01,
      formCot02Nro: this.formCot02Nro,
      formCot03Nro: this.formCot03Nro,
      formularioInspeccion: this.formularioInspeccion,
      smnVigente: this.SMN_VIGENTE,
      trabajadores,
      trabajadoresBajoSmn: this.trabajadoresBajoSmnLista.map(t => this.mapTrabajadorPdf(t)),
      totales: {
        totalHaberBasico: Number(this.totalesGrilla.totalHaberBasico) || 0,
        totalBonoAntiguedad: Number(this.totalesGrilla.totalBonoAntiguedad) || 0,
        totalBonoProduccion: Number(this.totalesGrilla.totalBonoProduccion) || 0,
        totalSubsidioFrontera: Number(this.totalesGrilla.totalSubsidioFrontera) || 0,
        totalTrabajoExtraordinario: Number(this.totalesGrilla.totalTrabajoExtraordinario) || 0,
        totalPagoDominical: Number(this.totalesGrilla.totalPagoDominical) || 0,
        totalOtrosBonos: Number(this.totalesGrilla.totalOtrosBonos) || 0,
        totalGanadoGlobal: Number(this.totalesGrilla.totalGanadoGlobal) || 0,
        totalDiferenciaSmn: Number(this.totalesGrilla.totalDiferenciaSmn) || 0,
        subtotalPlanillaDiferencia: Number(this.totalesGrilla.subtotalPlanillaDiferencia) || 0,
        totalAfp1271: Number(this.totalesGrilla.totalAfp1271) || 0,
        totalRcIva: Number(this.totalesGrilla.totalRcIva) || 0,
        totalOtrosDescuentos: Number(this.totalesGrilla.totalOtrosDescuentos) || 0,
        totalDescuentosGlobal: Number(this.totalesGrilla.totalDescuentosGlobal) || 0,
        totalLiquidoPagable: Number(this.totalesGrilla.totalLiquidoPagable) || 0,
        totalConsolidadoAporte: Number(this.totalesGrilla.totalConsolidadoAporte) || 0,
      },
      seccionC: this.seccionC,
      mora: {
        esPeriodoEnMora: this.esPeriodoEnMora,
        regionalMora: this.regionalMora,
        fechaObligacionFormal: this.fechaObligacionFormalMora,
        fechaPago: this.fechaPagoMora,
        fechaAnteriorPago: this.fechaAnteriorPagoMora,
        diasRetraso: this.diasRetrasoMora,
        tasaInteresAnual: this.tasaInteresAnualMora,
        salarioCotizableUltimaPlanilla: this.salarioCotizableUltimaPlanilla,
        cotizacionUltimaPlanilla: this.cotizacionUltimaPlanilla,
        ufvFechaObligacion: this.ufvFechaObligacion,
        ufvFechaAnteriorPago: this.ufvFechaAnteriorPago,
        factorUfv: this.factorUfvMora,
        aporteBase: this.aporteBaseMora,
        aporteActualizado: this.aporteActualizadoMora,
        actualizacionUfv: this.actualizacionMora,
        intereses: this.interesMora,
        multa10Interes: this.multa10InteresMora,
        cotizacionUltimaActualizada: this.cotizacionUltimaActualizada,
        multa1PorcientoPlazo: this.multa1PorcientoPlazoMora,
        totalRecargos: this.totalRecargosMora,
        gastosJudiciales: this.gastosJudicialesMora,
        totalLiquidacion: this.totalLiquidacionMora,
      },
      importeTotalACancelar: this.importeTotalACancelar,
      importeTotalEnLetras: this.importeTotalEnLetras,
    };
  }

  private construirDatosPdfDesdeHistorial(dec: any): DatosDocumentosPortalPdf {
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
      const hb = Number(d.haberBasico) || tg;
      const otrosBonos = Math.max(0, Number((tg - hb).toFixed(2)));
      const afp = Number((tg * 0.1271).toFixed(2));
      const esMenorSmn = Boolean(d.esMenorSmn || d.esPlanillaDiferencia);
      const tipoPersonal = Number(d.porcentajeAporte) === 3 ? 'RENTISTA' : 'PERMANENTE';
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
        diferenciaSmn: Number(d.diferenciaSmn) || 0,
        aporteDiferencia10: Number(d.aporteDiferencia10) || 0,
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
      fechaDeclaracionTexto: dec.fechaPresentacion ? `LA PAZ, ${dec.fechaPresentacion}` : this.fechaDeclaracionTexto || this.fechaDeclaracion,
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
    };
  }

  cargarMisDeclaraciones(): void {
    if (!this.empresaActiva) return;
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

  // --- Auxiliares UI ---

  nombreMes(num: number): string {
    const m = this.meses.find((item) => item.valor === num);
    return m ? m.nombre : `Mes ${num}`;
  }

  async mostrarAlerta(header: string, message: string): Promise<void> {
    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: ['Entendido']
    });
    await alert.present();
  }

  async mostrarToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 3500,
      position: 'bottom'
    });
    await toast.present();
  }
}
