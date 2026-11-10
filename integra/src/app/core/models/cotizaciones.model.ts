/**
 * cotizaciones.model.ts
 * Modelos para el Módulo de Cotizaciones, Planillas y Control de Mora - CSC / ASUSS
 */

export type TipoPlanilla = 'ACTIVO_10' | 'PASIVO_3' | 'DIFERENCIA_SMN';

export type EstadoPlanilla = 'BORRADOR' | 'APROBADA' | 'PAGADA' | 'RECHAZADA';

export type EstadoAporteMatriz = 'PENDIENTE' | 'VIGENTE' | 'EN_MORA' | 'EN_CONVENIO' | 'COACTIVO';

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

export interface ConvenioPago {
  cvp_id: number;
  cvp_empresa_id: number;
  cvp_numero_convenio: string;
  cvp_fecha_suscripcion: string;
  cvp_monto_total: number;
  cvp_cuota_inicial: number;
  cvp_saldo_insoluto: number;
  cvp_numero_cuotas: number;
  cvp_tasa_interes_mensual: number;
  cvp_estado: 'VIGENTE' | 'CUMPLIDO' | 'RESUELTO';
  cvp_cuotas_incumplidas: number;
  cvp_aportes_corrientes_al_dia: boolean;
}

export type EstadoReciboAporte = 'PENDIENTE_PAGO' | 'PAGADO' | 'CONCILIADO';

export interface ReciboAporte {
  id: number;
  planillaSalariosId: number;
  planillaId?: number;
  totalSalarioCotizable: number;
  aportePatronal10: number;
  diasMora: number;
  actualizacionUfv: number;
  interesMora: number;
  multas: number;
  deduccionMinSalud5: number;
  totalLiquidado: number;
  totalLiquidadoLiteral?: string;
  estado: EstadoReciboAporte;
  fechaLiquidacion: string;
  nroTransaccion?: string;
  fechaDepositoReportada?: string;
  montoDepositadoReportado?: number;
  bancoOrigen?: string;
  adjuntoComprobante?: string;
  observaciones?: string;
  planilla?: {
    id: number;
    gestion: number;
    mes: number;
    tipoPlanilla: string;
    estado: string;
    codigoTramite?: string;
    empresaId?: number;
    empresa?: {
      id: number;
      razonSocial: string;
      nroPatronal: string;
      nit: string;
    };
  };
  reciboOficial?: ReciboOficialCaja;
}

export interface ReciboOficialCaja {
  id: number;
  reciboAporteId?: number;
  nroReciboOficial: string;
  nroDepositoTransferencia: string;
  banco: string;
  cuentaCorriente: string;
  fechaDeposito: string;
  importeDepositadoBs: number;
  importeLiteral?: string;
  usuarioTesoreriaId?: number;
  fechaEmision: string;
  observaciones?: string;
}
