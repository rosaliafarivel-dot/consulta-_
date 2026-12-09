export type EstadoDeclaracion = 'BORRADOR' | 'PRESENTADA' | 'OBSERVADA' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
export type TipoRequisito = 'COT01' | 'PLANILLAS' | 'LIQUIDACION' | 'PAGO' | 'GESTORA' | 'PAGO_GESTORA';
export interface ArchivoGestion { id: string; tipo: TipoRequisito; nombre: string; mime: string; origen: string; }
export type EstadoDocumento = 'EN_REVISION' | 'ACEPTADO' | 'RECHAZADO';
export type AccionDocumento = 'AGREGAR' | 'RETIRAR' | 'REVISAR';
export interface VerificacionGestion { tipo: TipoRequisito; instancia?: string; presentado?: boolean; verificado: boolean; inconsistencia: boolean; faltante?: boolean; observaciones: string; funcionario: string; fecha: string; archivoId?: string | null; pago?: Partial<PagoGestion> | null; }
export interface RequisitoGestion { tipo: TipoRequisito; nombre: string; origen: string; aplica: boolean; disponible: boolean; verificado: boolean; estadoRevision?: string; fuenteDisponible?: boolean; archivos: ArchivoGestion[]; verificacion: VerificacionGestion | null; adicionales?: VerificacionGestion[]; }
export interface PagoGestion { banco: string; comprobante: string; fechaPago: string; fechaPresencial: string; monto: string; }
export interface ReciboGestion {
  id: string; numero: string; total: string; fecha: string; numeroComplementaria?: string | null;
  datos?: { saldo: string; af06?: object };
}
export interface EmpresaGestion { id: number; razonSocial: string; nit: string; accesoPortal?: { numeroPatronal: string } | null; }
export interface DatosGestion {
  nit?: string;
  inconsistencias?: string[];
  razonSocial: string; codigoPatronal: string | null; dependientes: number; aporte: string; complementarios: string; recargos: string;
  creadoEn?: string; presentadoEn?: string; horaPresentacionDisponible?: boolean; horaRecepcionDisponible?: boolean; codigoAsignadoInternamente?: boolean; advertencia?: string; totalCalculado?: string;
  detalles?: { ciTrabajador?: string; nombreTrabajador?: string; cargo?: string; haberBasico: string; totalGanado: string; montoAporte: string; porcentajeAporte?: string | number; smnVigente?: string | number; esPlanillaDiferencia?: boolean; baseCalculo?: string | number }[];
  portal?: {
    liquidacion: { fechaObligacionFormal: string; ufvObligacion?: { valor: number }; ufvPago?: { valor: number }; resultado: Record<string, number | string> };
    trabajadores?: Array<Record<string, any>>;
    totales?: Record<string, any>;
    sigep?: { id?: string; version?: number; metadatos?: Record<string, any> | null; totales?: Record<string, any> | null } | null;
  };
  liquidacion?: { ufvVencimiento: string; ufvLiquidacion: string; interesesMora: string; multaSobreIntereses: string; totalLiquidado: string } | null;
}
export interface DeclaracionGestion {
  id: string; codigo: string; empresaId: number; periodo: string; recibidoEn: string; diaPresentacion: string; fechaLimite: string;
  empresa?: { id: number; razonSocial: string; nit: string; tipoEmpleador: string; sector?: string };
  estado: EstadoDeclaracion; revision: number; total: string; datos: DatosGestion; pagoVerificado: PagoGestion | null;
  situacion: { fueraPlazo: boolean; presentacionTardia: boolean; pagoTardio: boolean; pago: string };
  requisitos: RequisitoGestion[]; impedimentos: string[]; permisos: { revisar: boolean }; funcionarioActual: string;
  excepcional?: boolean; justificacionExcepcional?: string | null; impedimentosCierre?: string[]; montoAcreditado?: string | null;
  verificaciones: VerificacionGestion[]; avisoRecibo?: string | null;
  parametrosPago?: { banco: string; fechaServidor: string };
  bloqueo?: BloqueoPeriodo | null;
  primerPendiente?: ObligacionGestion | null;
  cantidadPendientes?: number;
  seleccionable?: boolean;
  operacionAbiertaId?: string | null;
  requiereRecibosInstitucionales?: boolean;
  revisionRecibos?: string | null;
  recibosInstitucionales?: { uuid: string; tipo: string; titulo: string }[];
  representantes?: { id: string; periodos: string[]; pagador: import('../../../core/models/representante-pagador.model').RepresentantePagador | null }[];
  decision: { tipo: string; funcionario: string; fecha: string; motivo: string; recibo?: ReciboGestion | null } | null;
}
export interface ConsultaGestion { registros: DeclaracionGestion[]; total: number; pagina: number; paginas: number;
  resumen: { pendientes: number; dentro: number; mora: number; aprobadas: number; rechazadas: number;
    registradas?: number; enRevision?: number; observadas?: number }; consultadoEn: string; puedeRevisar: boolean; }
export interface FiltrosGestion { q: string; categoria: string; orden: string; pagina: number; fechas: string; desde: string; hasta: string; periodo: string;
  empresaId?: number; estado?: string; gestion?: string; ambito?: 'seguimiento' | 'revision'; }
export interface EntradaHistorialExpediente {
  fecha: string;
  funcionario: string | null;
  tipo: 'informativo' | 'aceptado' | 'rechazado' | 'excepcional' | 'general';
  titulo: string;
  documento: string | null;
  detalle: { etiqueta: string; texto: string } | null;
  estadoAnterior: string | null;
}
export interface HistorialExpediente {
  estado: EstadoDeclaracion;
  excepcional: boolean;
  revision: number;
  pagina: number;
  paginas: number;
  entradas: EntradaHistorialExpediente[];
}
export interface DisponibilidadComprobante { disponible: boolean; mensaje?: string; referencia?: string; }

export interface ObligacionGestion {
  periodo: string;
  declaracionId: string | null;
  codigo: string | null;
  importe: string | null;
  estado: string;
  elegible: boolean;
}
export interface BloqueoPeriodo { periodoSolicitado: string; anterior: ObligacionGestion; cantidad: number; }
export interface SeleccionGestion {
  filas: ObligacionGestion[];
  periodos: ObligacionGestion[];
  total: string;
  operacion: { id: string; ids: string[] } | null;
}
export interface ComprobanteOperacion {
  id: string;
  estado: EstadoDocumento;
  numero: string | null;
  monto: string | null;
  fechaPago: string | null;
  fechaPresencial: string | null;
  banco: string | null;
  evidencia: string | null;
  adjunto: { id: string; nombre: string; mime: string } | null;
  motivo: string | null;
}
export interface OperacionPlanillas {
  id: string;
  empresaId: number;
  tipoEmpleador?: string;
  revision: number;
  estado: 'ABIERTA' | 'APROBADA' | 'RECHAZADA' | 'OBSERVADA' | 'CANCELADA';
  total: string;
  periodos: DeclaracionGestion[];
  comprobantes: ComprobanteOperacion[];
  evidencias: { declaracionId: string; archivo: ArchivoGestion }[];
  financiera: { registrados: number; aceptados: number; pendientes: number; monto: string; importePendiente: string; diferencia: string };
  recibo: ReciboGestion | null;
  bloqueo: string | null;
  representantes?: { id: string; periodos: string[]; pagador: import('../../../core/models/representante-pagador.model').RepresentantePagador | null }[];
  recibosInstitucionales?: { uuid: string; tipo: string; titulo: string }[];
  revisionRecibos?: string | null;
  cierre: { pendientes: string[]; impedimentos: string[] } | null;
}
export interface CambioComprobante {
  accion: 'AGREGAR' | 'BORRADOR' | 'ACEPTAR' | 'RECHAZAR' | 'RETIRAR';
  id?: string;
  numero?: string;
  monto?: string;
  fechaPago?: string;
  motivo?: string;
  evidencia?: string | null;
}
