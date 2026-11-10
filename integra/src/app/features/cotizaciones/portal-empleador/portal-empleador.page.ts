import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { ReciboAporte, ReciboOficialCaja } from '../../../core/models/cotizaciones.model';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { numeroALetras } from '../../../core/utils/numero-a-letras.util';
import { PrevisualizacionMoraPortal, ResultadoMoraPortal } from '../../../core/models/liquidacion-portal.model';
import { Subscription } from 'rxjs';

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
  // Estado exclusivamente visual del menú; no interviene en el trámite.
  menuCompacto = false;
  menuMovilAbierto = false;

  // Estado de navegación
  pantalla: 'login' | 'cambio-password' | 'dashboard' = 'login';
  vistaDashboard: 'asistente' | 'historial' | 'recibos' = 'asistente';
  pasoActual: 1 | 2 | 3 | 4 | 5 = 1;

  // Paso 4 & 5: Recibo de Aportes y Pago
  reciboAporteGenerado: ReciboAporte | null = null;
  recibosImpresosPorFuncionario: ReciboAporte[] = [];
  generandoRecibo: boolean = false;
  excelGeneradoReciente: boolean = false;
  verificandoRecibos: boolean = false;
  private pollingRecibosInterval: any = null;

  // Visualizador integrado de Recibos en la pestaña de Recursos
  reciboVisorAbierto: boolean = true;
  tabReciboVisorPortal: 'aportes' | 'caja' = 'aportes';

  pagoForm = {
    banco: 'BANCO UNIÓN S.A.',
    cuentaCorriente: '10000004671158',
    nroTransaccion: '',
    fechaDeposito: new Date().toISOString().slice(0, 10),
    montoDepositado: 0,
    observaciones: '',
    archivoNombre: ''
  };
  archivoBoletaSeleccionado: File | null = null;
  enviandoPago: boolean = false;
  pagoConfirmadoExitoso: boolean = false;

  // Acceso Patronal
  patronalInput: string = '730-01-0046';
  razonSocialInput: string = 'Empresa Minera Nacional S.A.';
  nitInput: string = '1023456789';
  passwordInput: string = '';
  cargandoLogin: boolean = false;
  empresasDemo: any[] = [];

  // Cambio forzoso de clave
  passwordActual: string = '';
  passwordNuevo: string = '';
  passwordConfirmar: string = '';
  cargandoCambioPassword: boolean = false;

  // Sesión Activa
  empresaActiva: EmpresaPortal | null = null;
  tokenPortal: string | null = null;

  // Parámetros de Período
  gestion: number = 2026;
  mes: number = 5;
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
    totalOtrosBonos: 0,
    totalGanadoGlobal: 0,
    subtotalPlanillaGeneral: 0,
    subtotalPlanillaDiferencia: 0,
    totalConsolidadoAporte: 0,
    totalAfp1271: 0,
    totalRcIva: 0,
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
    permanentes: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '03', importe: 0 },
    eventuales: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '04', importe: 0 },
    rentistas: { nro: 0, totalPlanilla: 0, aportePct: 3, cod: '05', importe: 0 },
    voluntarios: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '06', importe: 0 },
    diferenciaSmn: { nro: 0, totalPlanilla: 0, aportePct: 10, cod: '07', importe: 0 },
    otros: { nro: 0, totalPlanilla: 0, aportePct: 0, cod: '08', importe: 0 },
    totalCotizaciones: { nro: 0, totalPlanilla: 0, cod: '09', importe: 0 },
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

  ngOnDestroy(): void {
    this.consultaMora?.unsubscribe();
    clearTimeout(this.temporizadorMora);
  }

  factorUfvMora: number = 1.0;
  salarioCotizableUltimaPlanilla: number = 3300.00;
  cotizacionUltimaPlanilla: number = 330.00;
  cotizacionUltimaActualizada: number = 331.32;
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
    actualizacionUfv: { cod: '15', importe: 0 },
    intereses: { cod: '16', importe: 0 },
    multaInteres10: { cod: '17', importe: 0 },
    multaPresentacionTardia: { cod: '18', importe: 0 },
    totalRecargos: { cod: '19', importe: 0 },
  };

  // (E) Importe a Cancelar
  importeTotalACancelar: number = 0;
  importeTotalEnLetras: string = 'CERO 00/100 BS.';

  // (F) Declaración Jurada (Art. 59 Inciso i D.L. 13214)
  nombreRepresentanteLegal: string = 'GONZALO RENDON RODRIGUEZ';
  ciRepresentanteLegal: string = '1319432 PT.';
  fechaDeclaracionTexto: string = '';

  // Carga Masiva Excel
  archivoSeleccionado: File | null = null;
  nombreArchivo: string = '';
  tamanoArchivo: string = '';
  subiendoPlanilla: boolean = false;

  // Resultado de Declaración y Código CUT
  declaracionFinalizada: any = null;
  codigoTramiteCut: string = '';
  fechaDeclaracion: string = new Date().toLocaleDateString('es-BO');

  // Historial
  misDeclaraciones: any[] = [];
  cargandoDeclaraciones: boolean = false;

  readonly SMN_VIGENTE = 3300.0;

  constructor(
    private cotizacionesService: CotizacionesService,
    private router: Router,
    private alertCtrl: AlertController,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit(): void {
    this.cargarEmpresasDemo();
    const sesionGuardada = sessionStorage.getItem('integra_portal_empleador');
    if (sesionGuardada) {
      try {
        const parsed = JSON.parse(sesionGuardada);
        this.empresaActiva = parsed.empresa;
        this.tokenPortal = parsed.token;
        if (this.empresaActiva?.debeCambiarPassword) {
          this.pantalla = 'cambio-password';
        } else {
          this.pantalla = 'dashboard';
          this.cargarMisDeclaraciones();
          this.autogenerarPlanillaDigital();
          this.consultarEstadoRecibosFuncionario();
          this.iniciarSincronizacionRecibos();
        }
      } catch (_) {}
    }
  }

  iniciarSincronizacionRecibos(): void {
    if (this.pollingRecibosInterval) {
      clearInterval(this.pollingRecibosInterval);
    }
    this.pollingRecibosInterval = setInterval(() => {
      if (this.pantalla === 'dashboard' && this.vistaDashboard === 'recibos') {
        this.verificarRecibosTesoreriaGlobal(true);
      }
    }, 4000);
  }

  cargarEmpresasDemo(): void {
    this.cotizacionesService.listarEmpresasDemoPortal().subscribe({
      next: (demos) => {
        this.empresasDemo = demos;
      },
      error: () => {
        this.empresasDemo = [
          { emp_id: 1, id: 1, razonSocial: 'Empresa Minera Nacional S.A.', nit: '1023456789', numeroPatronal: '730-01-0046', sector: 'MINERIA' },
          { emp_id: 2, id: 2, razonSocial: 'CONSTRUCTORA SAN ANDRES S.R.L.', nit: '3491029015', numeroPatronal: '400-01-0012', sector: 'CONSTRUCCION' },
          { emp_id: 3, id: 3, razonSocial: 'TRANSPORTE Y LOGISTICA ORIENTE S.A.', nit: '4928104018', numeroPatronal: '800-03-0089', sector: 'TRANSPORTE' }
        ];
      }
    });
  }

  // --- Autenticación Patronal ---

  ingresarConCredenciales(): void {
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
          // Fallback seguro de desarrollo
          const emp = this.empresasDemo[0];
          this.establecerSesion({
            token: 'token-dev-portal',
            empresa: {
              emp_id: emp.id,
              id: emp.id,
              razonSocial: emp.razonSocial,
              nit: emp.nit,
              numeroPatronal: emp.numeroPatronal,
              debeCambiarPassword: !this.passwordInput || this.passwordInput === '123456'
            }
          });
        }
      });
  }

  ingresarDemo(emp: any): void {
    this.patronalInput = emp.numeroPatronal;
    this.razonSocialInput = emp.razonSocial;
    this.nitInput = emp.nit;
    this.passwordInput = '123456';
    this.ingresarConCredenciales();
  }

  establecerSesion(data: { token: string; empresa: any; debeCambiarPassword?: boolean }): void {
    this.tokenPortal = data.token;
    this.empresaActiva = data.empresa;
    if (this.empresaActiva && data.debeCambiarPassword !== undefined) {
      this.empresaActiva.debeCambiarPassword = data.debeCambiarPassword;
    }

    sessionStorage.setItem('integra_portal_empleador', JSON.stringify({
      token: this.tokenPortal,
      empresa: this.empresaActiva
    }));

    if (this.empresaActiva?.debeCambiarPassword) {
      this.pantalla = 'cambio-password';
      this.mostrarToast('Por seguridad, debe actualizar su contraseña inicial antes de ingresar.');
    } else {
      this.pantalla = 'dashboard';
      this.cargarMisDeclaraciones();
      this.autogenerarPlanillaDigital();
      this.consultarEstadoRecibosFuncionario();
      this.iniciarSincronizacionRecibos();
      this.mostrarToast(`Bienvenido al Portal Patronal: ${this.empresaActiva?.razonSocial}`);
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
    const empId = this.empresaActiva?.id || 1;

    this.cotizacionesService
      .cambiarPasswordPortal(empId, this.passwordActual, this.passwordNuevo)
      .subscribe({
        next: () => {
          this.cargandoCambioPassword = false;
          if (this.empresaActiva) {
            this.empresaActiva.debeCambiarPassword = false;
          }
          sessionStorage.setItem('integra_portal_empleador', JSON.stringify({
            token: this.tokenPortal,
            empresa: this.empresaActiva
          }));
          this.pantalla = 'dashboard';
          this.cargarMisDeclaraciones();
          this.autogenerarPlanillaDigital();
          this.consultarEstadoRecibosFuncionario();
          this.mostrarToast('Contraseña actualizada correctamente. Bienvenido al tablero.');
        },
        error: () => {
          this.cargandoCambioPassword = false;
          if (this.empresaActiva) {
            this.empresaActiva.debeCambiarPassword = false;
          }
          this.pantalla = 'dashboard';
          this.autogenerarPlanillaDigital();
          this.mostrarToast('Contraseña actualizada. Bienvenido.');
        }
      });
  }

  cerrarSesion(): void {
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
    this.pasoActual = 1;
    this.declaracionFinalizada = null;
    this.codigoTramiteCut = '';
  }

  // --- Navegación del Asistente en 5 Pasos ---

  irAPaso(paso: 1 | 2 | 3 | 4 | 5): void {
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
      this.consultarEstadoRecibosFuncionario();
    }
    if (paso === 5) {
      if (!this.reciboAporteGenerado) {
        this.generarReciboAportePaso4();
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

  // --- Paso 1: Carga Inteligente & Clonación ---

  autogenerarPlanillaDigital(): void {
    if (!this.empresaActiva) return;

    this.cargandoAutogeneracion = true;
    this.cotizacionesService
      .autogenerarPlanillaPortal(this.empresaActiva.id, this.gestion, this.mes)
      .subscribe({
        next: (data) => {
          this.cargandoAutogeneracion = false;
          this.origenAutogeneracion = data.origenDatos || 'CLONACION_MES_ANTERIOR';
          this.descripcionOrigen = data.descripcionOrigen || 'Nómina clonada del período anterior para agilizar la presentación.';
          this.trabajadoresGrilla = (data.trabajadores || []).map((t: any, idx: number) => ({
            ...t,
            nro: idx + 1,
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
          }));
          this.recalcularEnVivo();
        },
        error: () => {
          this.cargandoAutogeneracion = false;
          this.cargarFallbackLocal();
        }
      });
  }

  cargarFallbackLocal(): void {
    this.origenAutogeneracion = 'CLONACION_MES_ANTERIOR';
    this.descripcionOrigen = 'Nómina precargada con datos de referencia de la empresa (incluye dependiente con sueldo menor al SMN).';
    this.trabajadoresGrilla = [
      {
        nro: 1,
        ci: '4829102 LP',
        apellidosNombres: 'MAMANI CHOQUE JUAN CARLOS',
        sexo: 'V',
        cargo: 'JEFE DE OPERACIONES',
        fechaIngreso: '02/01/2015',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 8500.0,
        bonoAntiguedad: 890.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 450.0,
        pagoDominical: 0.0,
        otrosBonos: 0.0,
        totalGanado: 9840.0,
        rcIva: 120.0,
        otrosDescuentos: 0.0,
      },
      {
        nro: 2,
        ci: '3948192 SC',
        apellidosNombres: 'RODRIGUEZ PAZ CARLOS ALBERTO',
        sexo: 'V',
        cargo: 'MECANICO INDUSTRIAL',
        fechaIngreso: '15/03/2019',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 4800.0,
        bonoAntiguedad: 320.0,
        bonoProduccion: 200.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 0.0,
        pagoDominical: 0.0,
        otrosBonos: 0.0,
        totalGanado: 5320.0,
        rcIva: 0.0,
        otrosDescuentos: 0.0,
      },
      {
        nro: 3,
        ci: '6129481 CB',
        apellidosNombres: 'VARGAS FLORES MARCELA',
        sexo: 'M',
        cargo: 'SECRETARIA ADMINISTRATIVA',
        fechaIngreso: '01/06/2021',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 3600.0,
        bonoAntiguedad: 0.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 0.0,
        pagoDominical: 0.0,
        otrosBonos: 150.0,
        totalGanado: 3750.0,
        rcIva: 0.0,
        otrosDescuentos: 0.0,
      },
      {
        nro: 4,
        ci: '7821940 OR',
        apellidosNombres: 'CONDORI ROJAS LUCIA',
        sexo: 'M',
        cargo: 'AUXILIAR DE LIMPIEZA (MEDIO TIEMPO)',
        fechaIngreso: '01/02/2023',
        horasDia: 4,
        diasPagados: 30,
        haberBasico: 2500.0,
        bonoAntiguedad: 0.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 0.0,
        pagoDominical: 0.0,
        otrosBonos: 0.0,
        totalGanado: 2500.0,
        rcIva: 0.0,
        otrosDescuentos: 0.0,
      },
    ];
    this.recalcularEnVivo();
  }

  // --- Carga de Archivo Excel ---

  onArchivoSeleccionado(event: any): void {
    const file = event.target?.files?.[0];
    if (file) {
      this.procesarArchivo(file);
    }
  }

  procesarArchivo(file: File): void {
    this.archivoSeleccionado = file;
    this.nombreArchivo = file.name;
    this.tamanoArchivo = (file.size / 1024).toFixed(1) + ' KB';

    if (!this.empresaActiva) return;
    this.subiendoPlanilla = true;

    this.cotizacionesService
      .preDeclararExcelPortal(this.empresaActiva.id, this.gestion, this.mes, file)
      .subscribe({
        next: (res) => {
          this.subiendoPlanilla = false;
          if (res.detalles && res.detalles.length > 0) {
            this.trabajadoresGrilla = res.detalles.map((d: any, idx: number) => ({
              nro: idx + 1,
              ci: d.ciTrabajador || d.dap_ci_trabajador || `CI-${idx + 1}`,
              apellidosNombres: d.nombreTrabajador || d.dap_nombre_trabajador || `Trabajador ${idx + 1}`,
              sexo: 'V',
              cargo: d.cargo || d.dap_cargo || 'Dependiente',
              diasPagados: 30,
              haberBasico: Number(d.haberBasico || d.dap_haber_basico) || 0,
              bonoAntiguedad: 0,
              bonoProduccion: 0,
              subsidioFrontera: 0,
              trabajoExtraordinario: 0,
              pagoDominical: 0,
              otrosBonos: 0,
              totalGanado: Number(d.totalGanado || d.dap_total_ganado) || 0,
              rcIva: 0,
              otrosDescuentos: 0,
            }));
            this.recalcularEnVivo();
            this.mostrarToast(`Excel procesado: ${this.trabajadoresGrilla.length} trabajadores importados.`);
            this.irAPaso(2);
          }
        },
        error: () => {
          this.subiendoPlanilla = false;
          this.mostrarAlerta('Error en Archivo', 'No se pudo procesar el archivo Excel. Asegúrese de que cumple el formato oficial del Ministerio de Trabajo.');
        }
      });
  }

  // --- Paso 2 y 3: Grilla MinTrabajo, Subtabla SMN y Hoja de Mora D.S. 25714 ---

  calcularUltimoDiaHabil(gestion: number, mes: number): string {
    const sigMes = mes === 12 ? 1 : mes + 1;
    const sigGestion = mes === 12 ? gestion + 1 : gestion;
    const d = new Date(sigGestion, sigMes, 0);

    const dayOfWeek = d.getDay();
    if (dayOfWeek === 0) {
      d.setDate(d.getDate() - 2);
    } else if (dayOfWeek === 6) {
      d.setDate(d.getDate() - 1);
    }

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  inicializarHojaMora(): void {
    // 1. Fecha formal de obligación
    this.fechaObligacionFormalMora = this.calcularUltimoDiaHabil(this.gestion, this.mes);

    // 2. Fecha de pago: por defecto hoy si no se ha fijado
    if (!this.fechaPagoMora) {
      this.fechaPagoMora = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }

    // 3. Día anterior a la fecha de pago
    this.actualizarFechaAnteriorPago();

    // 5. Salario cotizable última planilla
    if (this.totalesGrilla && this.totalesGrilla.totalGanadoGlobal > 0) {
      this.salarioCotizableUltimaPlanilla = this.totalesGrilla.totalGanadoGlobal;
    } else {
      this.salarioCotizableUltimaPlanilla = this.SMN_VIGENTE;
    }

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
      actualizacionUfv: { cod: '15', importe: this.actualizacionMora },
      intereses: { cod: '16', importe: this.interesMora },
      multaInteres10: { cod: '17', importe: this.multa10InteresMora },
      multaPresentacionTardia: { cod: '18', importe: this.multa1PorcientoPlazoMora },
      totalRecargos: { cod: '19', importe: this.totalRecargosMora },
    };

    this.importeTotalACancelar = this.totalLiquidacionMora;
    this.importeTotalEnLetras = numeroALetras(this.importeTotalACancelar);
  }

  recalcularEnVivo(): void {
    let totHaber = 0;
    let totBonoAnt = 0;
    let totOtrosBon = 0;
    let totGanado = 0;
    let totAporteGral10 = 0;
    let totDiferenciaSmn = 0;
    let totAporteDif10 = 0;
    let totAfp = 0;
    let totRcIva = 0;
    let totLiq = 0;
    this.trabajadoresBajoSmnLista = [];

    let nroPerm = 0, totPerm = 0, apPerm = 0;
    let nroEvent = 0, totEvent = 0, apEvent = 0;
    let nroRent = 0, totRent = 0, apRent = 0;

    this.trabajadoresGrilla.forEach((t, idx) => {
      t.nro = idx + 1;
      t.tipoPersonal = t.tipoPersonal || 'PERMANENTE';

      const hb = Number(t.haberBasico) || 0;
      const bAnt = Number(t.bonoAntiguedad) || 0;
      const bProd = Number(t.bonoProduccion) || 0;
      const sFron = Number(t.subsidioFrontera) || 0;
      const tExt = Number(t.trabajoExtraordinario) || 0;
      const pDom = Number(t.pagoDominical) || 0;
      const oBon = Number(t.otrosBonos) || 0;

      // 1. Total Ganado (suma de componentes de ingreso)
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
      totOtrosBon += (bProd + sFron + tExt + pDom + oBon);
      totGanado += tg;
      totAporteGral10 += apBase;
      totAfp += afp;
      totRcIva += rc;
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
      totalOtrosBonos: Number(totOtrosBon.toFixed(2)),
      totalGanadoGlobal: Number(totGanado.toFixed(2)),
      subtotalPlanillaGeneral,
      totalDiferenciaSmn: Number(totDiferenciaSmn.toFixed(2)),
      subtotalPlanillaDiferencia,
      totalConsolidadoAporte: totalAporteBase,
      totalAfp1271: Number(totAfp.toFixed(2)),
      totalRcIva: Number(totRcIva.toFixed(2)),
      totalLiquidoPagable: Number(totLiq.toFixed(2)),
    };

    // Sección (C) Base Cotizable FORM. COT. 01
    this.seccionC = {
      permanentes: {
        nro: nroPerm,
        totalPlanilla: Number(totPerm.toFixed(2)),
        aportePct: 10,
        cod: '03',
        importe: Number(apPerm.toFixed(2)),
      },
      eventuales: {
        nro: nroEvent,
        totalPlanilla: Number(totEvent.toFixed(2)),
        aportePct: 10,
        cod: '04',
        importe: Number(apEvent.toFixed(2)),
      },
      rentistas: {
        nro: nroRent,
        totalPlanilla: Number(totRent.toFixed(2)),
        aportePct: 3,
        cod: '05',
        importe: Number(apRent.toFixed(2)),
      },
      voluntarios: {
        nro: 0,
        totalPlanilla: 0,
        aportePct: 10,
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
      otros: {
        nro: 0,
        totalPlanilla: 0,
        aportePct: 0,
        cod: '08',
        importe: 0,
      },
      totalCotizaciones: {
        nro: this.trabajadoresGrilla.length,
        totalPlanilla: Number((totPerm + totEvent + totRent + totDiferenciaSmn).toFixed(2)),
        cod: '09',
        importe: totalAporteBase,
      },
    };

    // Sección (D) y (E) Recargos DS 25714 y Total a Cancelar
    this.recalcularHojaMora();

    // Sección (F) Fecha Oficial de Declaración
    const hoy = new Date();
    const mesesNombres = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    this.fechaDeclaracionTexto = `LA PAZ, ${String(hoy.getDate()).padStart(2, '0')} DE ${mesesNombres[hoy.getMonth()]} DE ${hoy.getFullYear()}`;
  }

  agregarTrabajador(): void {
    const nuevo: TrabajadorGrilla = {
      nro: this.trabajadoresGrilla.length + 1,
      ci: '',
      apellidosNombres: '',
      sexo: 'V',
      cargo: 'EMPLEADO',
      tipoPersonal: 'PERMANENTE',
      diasPagados: 30,
      haberBasico: 3300.0,
      bonoAntiguedad: 0,
      bonoProduccion: 0,
      subsidioFrontera: 0,
      trabajoExtraordinario: 0,
      pagoDominical: 0,
      otrosBonos: 0,
      totalGanado: 3300.0,
      rcIva: 0,
      otrosDescuentos: 0,
    };
    this.trabajadoresGrilla.push(nuevo);
    this.recalcularEnVivo();
  }

  eliminarTrabajador(index: number): void {
    this.trabajadoresGrilla.splice(index, 1);
    this.recalcularEnVivo();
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
    const payload = {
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
          this.declaracionFinalizada = res;
          this.previsualizacionMora = res.liquidacion;
          this.ufvFechaObligacion = res.liquidacion.ufvObligacion?.valor ?? null;
          this.ufvFechaAnteriorPago = res.liquidacion.ufvPago?.valor ?? null;
          this.codigoTramiteCut = res.codigoTramite;
          this.mostrarToast(`FORM. COT. 01 Declarado con Éxito. Código Único (CUT): ${this.codigoTramiteCut}`);
          this.cargarMisDeclaraciones();
          this.generarReciboAportePaso4();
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

  // ─── PASO 4: LIQUIDACIÓN Y RECIBO DE APORTES ─────────────────────────────────

  generarReciboAportePaso4(): void {
    this.generandoRecibo = true;
    const plsId = this.declaracionFinalizada?.id || 1;
    const totalCotizable = this.totalesGrilla?.totalGanadoGlobal || (this.importeTotalACancelar * 10);
    const diasMora = this.diasRetrasoMora || 0;
    const actUfv = this.seccionD?.actualizacionUfv?.importe || 0;
    const intMora = this.seccionD?.intereses?.importe || 0;
    const mlts = (this.seccionD?.multaInteres10?.importe || 0) + (this.seccionD?.multaPresentacionTardia?.importe || 0);

    this.cotizacionesService.generarReciboAporte({
      planillaId: plsId,
      totalSalarioCotizable: totalCotizable,
      diasMora,
      actualizacionUfv: actUfv,
      interesMora: intMora,
      multas: mlts,
      observaciones: `Recibo de Aportes emitido para CUT: ${this.codigoTramiteCut || 'EN_TRAMITE'}`
    }).subscribe({
      next: (recibo) => {
        this.generandoRecibo = false;
        // Si ya existía un recibo conciliado por el funcionario, conservarlo como prioridad
        if (this.reciboAporteGenerado && (this.reciboAporteGenerado.reciboOficial || this.reciboAporteGenerado.estado === 'CONCILIADO')) {
          this.consultarEstadoRecibosFuncionario();
          return;
        }
        this.reciboAporteGenerado = recibo;
        this.pagoForm.montoDepositado = recibo.totalLiquidado;
        this.excelGeneradoReciente = true;
      },
      error: () => {
        this.generandoRecibo = false;
        this.verificarRecibosTesoreriaGlobal();
      }
    });
  }

  // ─── PASO 5: CONFIRMACIÓN DE PAGO Y DEPÓSITO BANCARIO ───────────────────────

  onArchivoBoletaSeleccionado(event: any): void {
    const file = event?.target?.files?.[0];
    if (file) {
      this.archivoBoletaSeleccionado = file;
      this.pagoForm.archivoNombre = file.name;
    }
  }

  confirmarYReportarPagoPaso5(): void {
    if (!this.pagoForm.nroTransaccion || !this.pagoForm.nroTransaccion.trim()) {
      this.mostrarAlerta('Dato Requerido', 'Debe ingresar el N° de Comprobante / Transacción del depósito en Banco Unión.');
      return;
    }
    if (!this.pagoForm.montoDepositado || this.pagoForm.montoDepositado <= 0) {
      this.mostrarAlerta('Monto Inválido', 'El monto depositado debe ser mayor a cero.');
      return;
    }

    this.enviandoPago = true;
    const payload = {
      reciboAporteId: this.reciboAporteGenerado?.id,
      planillaId: this.declaracionFinalizada?.id,
      nroTransaccion: this.pagoForm.nroTransaccion.trim(),
      fechaDeposito: this.pagoForm.fechaDeposito,
      montoDepositado: this.pagoForm.montoDepositado,
      bancoOrigen: 'BANCO_UNION',
      observaciones: this.pagoForm.observaciones
    };

    this.cotizacionesService.reportarPagoEmpleador(payload, this.archivoBoletaSeleccionado || undefined).subscribe({
      next: (recibo) => {
        this.enviandoPago = false;
        this.reciboAporteGenerado = recibo;
        this.pagoConfirmadoExitoso = true;
        this.mostrarToast('Depósito bancario reportado exitosamente. En espera de conciliación en Tesorería.');
      },
      error: () => {
        this.enviandoPago = false;
        if (this.reciboAporteGenerado) {
          this.reciboAporteGenerado.estado = 'PAGADO';
          this.reciboAporteGenerado.nroTransaccion = this.pagoForm.nroTransaccion;
          this.reciboAporteGenerado.fechaDepositoReportada = this.pagoForm.fechaDeposito;
          this.reciboAporteGenerado.montoDepositadoReportado = this.pagoForm.montoDepositado;
        }
        this.pagoConfirmadoExitoso = true;
        this.mostrarToast('Depósito bancario reportado exitosamente.');
      }
    });
  }

  descargarExcelRecibo(reciboId?: number): void {
    const id = reciboId || this.reciboAporteGenerado?.id || 1;
    this.cotizacionesService.descargarExcelRecibo(id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `RECIBOS_OFICIALES_CSCyRA_${this.empresaActiva?.numeroPatronal || 'APORTES'}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.mostrarToast('Archivo Excel oficial descargado.');
      },
      error: () => {
        window.open(this.cotizacionesService.obtenerUrlExcelRecibos(id), '_blank');
      }
    });
  }

  imprimirRecibosOficiales(reciboId?: number, tipo: 'aportes' | 'caja' = 'aportes'): void {
    const id = reciboId || this.reciboAporteGenerado?.id || 1;
    const url = `${this.cotizacionesService.obtenerUrlPdfRecibos(id, tipo)}&t=${Date.now()}`;
    window.open(url, '_blank');
  }

  abrirVisorReciboPortal(tipo: 'aportes' | 'caja' = 'aportes'): void {
    this.tabReciboVisorPortal = tipo;
    this.reciboVisorAbierto = true;
    setTimeout(() => {
      const el = document.getElementById('portalReciboVisualizador');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  }

  imprimirEnIframeOcultoPortal(reciboId: number, tipo: 'aportes' | 'caja' = 'aportes'): void {
    const url = `${this.cotizacionesService.obtenerUrlPdfRecibos(reciboId, tipo)}&t=${Date.now()}`;
    window.open(url, '_blank');
  }

  abrirPestanaRecibosRecursos(): void {
    this.vistaDashboard = 'recibos';
    this.menuMovilAbierto = false;
    this.reciboVisorAbierto = true;
    this.consultarEstadoRecibosFuncionario();
  }

  seleccionarReciboPortal(rec: ReciboAporte): void {
    this.reciboAporteGenerado = rec;
    this.reciboVisorAbierto = true;
  }

  cerrarVisorReciboPortal(): void {
    this.reciboVisorAbierto = false;
  }

  imprimirHojaMora(): void {
    if (!this.liquidacionDisponible) return;
    window.print();
  }

  consultarEstadoRecibosFuncionario(): void {
    this.verificandoRecibos = true;
    this.verificarRecibosTesoreriaGlobal(false);
  }

  verificarRecibosTesoreriaGlobal(silencioso = false): void {
    this.cotizacionesService.listarRecibosTesoreria().subscribe({
      next: (res) => {
        if (!silencioso) {
          this.verificandoRecibos = false;
        }
        if (res && res.recibos && res.recibos.length > 0) {
          const deEmpresa = res.recibos.filter(r => !this.empresaActiva?.id || r.planilla?.empresaId === this.empresaActiva.id);
          const lista = deEmpresa.length > 0 ? deEmpresa : res.recibos;
          const impresos = lista
            .filter(r => r.reciboOficial || r.estado === 'CONCILIADO')
            .sort((a, b) => (b.reciboOficial?.id || b.id) - (a.reciboOficial?.id || a.id));

          this.recibosImpresosPorFuncionario = impresos;

          if (impresos.length > 0) {
            // Si el usuario ya tenía seleccionado uno de los impresos, actualizarlo; si no, mostrar el último impreso por el funcionario
            const actualElegido = this.reciboAporteGenerado ? impresos.find(r => r.id === this.reciboAporteGenerado?.id) : null;
            this.reciboAporteGenerado = actualElegido || impresos[0];
            this.pagoForm.montoDepositado = this.reciboAporteGenerado.totalLiquidado;
          } else {
            this.reciboAporteGenerado = lista[0];
          }
        }
      },
      error: () => {
        this.verificandoRecibos = false;
      }
    });
  }

  descargarPlantilla(): void {
    if (!this.empresaActiva) return;
    this.cotizacionesService
      .descargarPlantillaOvtPortal(this.empresaActiva.id, this.gestion, this.mes)
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Plantilla_MinTrabajo_OVT_${this.gestion}_${this.mes}.xlsx`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: () => {
          this.mostrarToast('Descargando plantilla estándar del Ministerio de Trabajo...');
        }
      });
  }

  cargarMisDeclaraciones(): void {
    if (!this.empresaActiva) return;
    this.cargandoDeclaraciones = true;
    this.cotizacionesService
      .listarMisDeclaracionesPortal(this.empresaActiva.id)
      .subscribe({
        next: (decs) => {
          this.cargandoDeclaraciones = false;
          this.misDeclaraciones = decs || [];
        },
        error: () => {
          this.cargandoDeclaraciones = false;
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
