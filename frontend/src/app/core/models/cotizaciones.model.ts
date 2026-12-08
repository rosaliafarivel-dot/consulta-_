/**
 * cotizaciones.model.ts
 * Modelos para el Módulo de Cotizaciones, Planillas y Control de Mora - CSC / ASUSS
 */

export type TipoPlanilla = 'ACTIVO_10' | 'PASIVO_3' | 'DIFERENCIA_SMN';

export type EstadoPlanilla = 'BORRADOR' | 'APROBADA' | 'PAGADA' | 'RECHAZADA';

export type EstadoAporteMatriz = 'PENDIENTE' | 'VIGENTE' | 'EN_MORA' | 'EN_CONVENIO' | 'COACTIVO' | 'NO_AFILIADA';

export interface DetalleAporte {
  dap_id?: number;
  dap_ci_trabajador: string;
  dap_nombre_trabajador: string;
  dap_total_ganado: number;
  dap_haber_basico: number;
  dap_smn_vigente?: number;
  dap_es_planilla_diferencia?: boolean;
  dap_es_menor_smn?: boolean;
  dap_base_calculo?: number;
  dap_porcentaje_aporte?: number;
  dap_monto_aporte: number;
  dap_aporte_base_10?: number;
  dap_diferencia_smn?: number;
  dap_aporte_diferencia_10?: number;
  dap_aporte_total_trabajador?: number;
  dap_cargo?: string;
  dap_observacion?: string;
  // Aliases camelCase
  ciTrabajador?: string;
  nombreTrabajador?: string;
  totalGanado?: number;
  haberBasico?: number;
  smnVigente?: number;
  esPlanillaDiferencia?: boolean;
  esMenorSmn?: boolean;
  baseCalculo?: number;
  porcentajeAporte?: number;
  montoAporte?: number;
  aporteBase10?: number;
  diferenciaSmn?: number;
  aporteDiferencia10?: number;
  aporteTotalTrabajador?: number;
}

export interface PlanillaSalarios {
  pls_id: number;
  pls_empresa_id: number;
  pls_periodo_gestion: number;
  pls_periodo_mes: number;
  pls_fecha_presentacion: string;
  pls_numero_empleados: number;
  pls_tipo_planilla: TipoPlanilla;
  pls_estado: EstadoPlanilla;
  pls_total_aporte: number;
  pls_subtotal_aporte_general?: number;
  pls_subtotal_aporte_diferencia_smn?: number;
  pls_total_aporte_consolidado?: number;
  pls_total_ganado_planilla?: number;
  pls_total_diferencia_smn?: number;
  pls_empleados_menores_smn?: number;
  pls_observaciones?: string | null;
  detalles?: DetalleAporte[];
  sancion?: SancionPlanilla | null;
  // Aliases camelCase
  subtotalAporteGeneral?: number;
  subtotalAporteDiferenciaSmn?: number;
  totalAporteConsolidado?: number;
  totalGanadoPlanilla?: number;
  totalDiferenciaSmn?: number;
  empleadosMenoresSmn?: number;
}

export interface CalculoAporteResultado {
  esPlanillaDiferencia: boolean;
  esMenorSmn?: boolean;
  smnVigente: number;
  baseCalculo: number;
  porcentajeAporte: number;
  montoAporte: number;
  totalGanado?: number;
  haberBasico?: number;
  aporteBase10?: number;
  diferenciaSmn?: number;
  aporteDiferencia10?: number;
  aporteTotalTrabajador?: number;
}

export interface MatrizControlAportes {
  id: number;
  empresaId: number;
  periodoGestion: number;
  periodoMes: number;
  estadoAporte: EstadoAporteMatriz;
  fechaVencimiento: string;
  fechaVencimientoOriginal?: string | null;
  ampliacionDiasTotal?: number;
  fechaExtension?: string | null;
  fechaPago?: string | null;
  planillaSalariosId?: number | null;
  montoAdeudado: number;
  observaciones?: string | null;
}

export interface LiquidacionMora {
  lqm_id: number;
  lqm_planilla_salarios_id: number;
  lqm_fecha_liquidacion: string;
  lqm_dias_mora: number;
  lqm_ufv_vencimiento: number;
  lqm_ufv_liquidacion: number;
  lqm_tasa_interes_bcb: number;
  lqm_monto_capital_original: number;
  lqm_monto_actualizado_ufv: number;
  lqm_monto_intereses: number;
  lqm_monto_multa_mora: number;
  lqm_monto_total_deuda: number;
  lqm_estado: string;
}

export interface SancionPlanilla {
  spl_id: number;
  spl_tipo_sancion: string;
  spl_meses_atraso: number;
  spl_porcentaje_aplicado: number;
  spl_monto_multa: number;
  spl_estado: string;
}

export interface BloqueoMora {
  blm_id: number;
  blm_empresa_id: number;
  blm_fecha_inicio: string;
  blm_fecha_fin?: string | null;
  blm_estado: 'ACTIVO' | 'LEVANTADO';
  blm_solo_emergencias: boolean;
  blm_motivo_bloqueo?: string | null;
  blm_motivo_levantamiento?: string | null;
}

export interface MetadataAmortizacionDs25714 {
  empresaNombre?: string;
  nit?: string;
  numeroPatronal?: string;
  fechaReporte: string;
  fechaAnteriorReporte?: string;
  ufvReporte: number;
  tasaInteresAnual: number;
  tasaInteresMensual: number;
  aportesDevengados: number;
  actualizaciones: number;
  intereses: number;
  multas: number;
  gastosJudiciales: number;
  subtotalDeuda: number;
  fechaDepositoInicial: string;
  porcentajeDepositoInicial?: number;
  cuotaInicial: number;
  importeTotalFinanciar: number;
  cuotaMensualExacta: number;
  cuotaUfvMensual: number;
  notaPeriodoDeuda?: string;
  notaCargoNumero?: string;
  citeInformeTecnico?: string;
  hojaRuta?: string;
  fechaHojaRuta?: string;
  numeroReciboOficial?: string;
  fechaReciboOficial?: string;
  numeroDepositoInicial?: string;
  matriculaSeprec?: string;
  testimonioPoder?: string;
  testimonioConstitucion?: string;
  requisitosPresentados?: string[];
  lugarFechaPie?: string;
}

export interface UfvTablaAmortizacionInfo {
  fechaReporte: string;
  fechaAnterior: string;
  esFinDeSemana: boolean;
  ufvReporte: number;
  ufvDiaReporte: number;
  tasaInteresAnual: number;
  tasaAmortizacionMensual: number;
  fuenteUfv?: string;
  ultimaFechaBcb?: string | null;
  ufvDisponible?: boolean;
  mensajeError?: string | null;
}

export interface NotaAvisoCoactiva {
  id: number;
  nav_id: number;
  empresaId: number;
  nav_empresa_id: number;
  liquidacionMoraId?: number | null;
  numeroNota: string;
  nav_numero_nota: string;
  fechaEmision: string;
  fechaVencimiento: string;
  fechaVencimientoOriginal?: string | null;
  ampliacionDiasTotal?: number;
  fechaExtension?: string | null;
  montoNotificado: number;
  nav_monto_notificado: number;
  estado: string;
  nav_estado: string;
  periodosDeudores?: string | null;
  observaciones?: string | null;
  tieneArchivoFirmado?: boolean;
  archivoFirmadoNombre?: string | null;
  archivoFirmadoFecha?: string | null;
}

export interface NotaCargoCoactiva {
  id: number;
  nca_id: number;
  empresaId: number;
  nca_empresa_id: number;
  liquidacionMoraId?: number | null;
  notaAvisoId?: number | null;
  numeroNota: string;
  nca_numero_nota: string;
  fechaEmision: string;
  montoBase: number;
  nca_monto_base: number;
  recargo3Pct: number;
  nca_recargo_3pct: number;
  totalConRecargo: number;
  nca_total_con_recargo: number;
  estado: string;
  nca_estado: string;
  observaciones?: string | null;
  tieneArchivoFirmado?: boolean;
  archivoFirmadoNombre?: string | null;
  archivoFirmadoFecha?: string | null;
}

export interface InformeProcesoCoactivo {
  id: number;
  ipc_id: number;
  empresaId: number;
  ipc_empresa_id: number;
  notaCargoId?: number | null;
  numeroInforme: string;
  ipc_numero_informe: string;
  fechaEmision: string;
  montoCoactivo: number;
  ipc_monto_coactivo: number;
  estadoProceso: string;
  ipc_estado_proceso: string;
  detallePeriodos?: string | null;
  observaciones?: string | null;
  abogadoId?: number | null;
}

export interface DetallePeriodoDeudaConvenio {
  periodo: string;
  periodoGestion?: number;
  periodoMes?: number;
  fechaVencimiento: string;
  fechaVencimientoOriginal?: string | null;
  ampliacionDiasTotal?: number;
  fechaExtension?: string | null;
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
}

export interface DesgloseDeudaConvenioEmpresa {
  empresaId: number;
  empresaNombre: string;
  nit: string;
  numeroPatronal: string;
  sectorEmpresa?: string;
  plazoDiasSector?: number;
  tieneDeudaEnBd: boolean;
  periodosEnMoraCount: number;
  periodosEnMoraLista: string[];
  detallePeriodos?: DetallePeriodoDeudaConvenio[];
  fechaReporte: string;
  fechaAnteriorReporte: string;
  ufvReporte: number;
  tasaInteresAnual: number;
  aportesDevengados: number;
  actualizaciones: number;
  intereses: number;
  multas: number;
  gastosJudiciales: number;
  subtotalDeuda: number;
  cuotaInicial30: number;
  importeTotalFinanciar: number;
  notaCargoActiva?: NotaCargoCoactiva | null;
  notaAvisoActiva?: NotaAvisoCoactiva | null;
  convenioVigenteActivo?: {
    id: number;
    numeroConvenio: string;
    fechaSuscripcion: string;
    saldoInsoluto: number;
  } | null;
  enProcesoJudicial?: boolean;
  informeCoactivoActivo?: InformeProcesoCoactivo | null;
  representanteLegal?: string;
  ultimaPlanillaPresentada?: {
    id: number;
    periodoGestion: number;
    periodoMes: number;
    periodoTexto: string;
    fechaPresentacion?: string;
    estado: string;
    totalAporte: number;
  } | null;
  notaCargoNumero: string;
  notaPeriodoDeuda: string;
}

export interface CuotaConvenio {
  id: number;
  cuc_id: number;
  convenioId: number;
  numeroCuota: number;
  fechaVencimiento: string;
  fechaVencimientoOriginal?: string | null;
  ampliacionDiasTotal?: number;
  fechaExtension?: string | null;
  saldoInicialCuota: number;
  interesCuota: number;
  capitalCuota: number;
  totalCuota: number;
  totalCuotaExacta?: number;
  cuotaUfv?: number;
  ufvBase?: number;
  ufvDiaDeposito?: number | null;
  cuotaActualizadaBs?: number | null;
  diferenciaUfvBs?: number | null;
  estado: 'PENDIENTE' | 'PAGADA' | 'VENCIDA';
  fechaPago?: string | null;
  montoPagado?: number | null;
  observaciones?: string | null;
}

export interface ConvenioPago {
  id?: number;
  cvp_id: number;
  empresaId?: number;
  cvp_empresa_id: number;
  numeroConvenio?: string;
  cvp_numero_convenio: string;
  fechaSuscripcion?: string;
  cvp_fecha_suscripcion: string;
  montoTotal?: number;
  cvp_monto_total: number;
  cuotaInicial?: number;
  cvp_cuota_inicial: number;
  saldoInsoluto?: number;
  cvp_saldo_insoluto: number;
  numeroCuotas?: number;
  cvp_numero_cuotas: number;
  tasaInteresMensual?: number;
  cvp_tasa_interes_mensual: number;
  estado?: 'VIGENTE' | 'INCUMPLIDO' | 'CUMPLIDO' | 'RESUELTO';
  cvp_estado: 'VIGENTE' | 'INCUMPLIDO' | 'CUMPLIDO' | 'RESUELTO';
  estadoSeguimiento?: 'VIGENTE' | 'INCUMPLIDO' | 'CUMPLIDO' | 'RESUELTO';
  cuotasVencidas?: number;
  cuotasIncumplidas?: number;
  cvp_cuotas_incumplidas: number;
  aportesCorreientesAlDia?: boolean;
  cvp_aportes_corrientes_al_dia: boolean;
  observaciones?: string | null;
  metadataAmortizacion?: MetadataAmortizacionDs25714;
  tieneArchivoFirmado?: boolean;
  archivoFirmadoNombre?: string | null;
  archivoFirmadoFecha?: string | null;
  cuotas?: CuotaConvenio[];
}
