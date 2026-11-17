export type EstadoDeclaracion = 'BORRADOR' | 'PRESENTADA' | 'OBSERVADA' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
export type TipoRequisito = 'COT01' | 'PLANILLAS' | 'LIQUIDACION' | 'PAGO' | 'GESTORA' | 'PAGO_GESTORA';
export interface ArchivoGestion { id: string; tipo: TipoRequisito; nombre: string; mime: string; origen: string; }
export interface VerificacionGestion { tipo: TipoRequisito; verificado: boolean; inconsistencia: boolean; faltante?: boolean; observaciones: string; funcionario: string; fecha: string; }
export interface RequisitoGestion { tipo: TipoRequisito; nombre: string; origen: string; aplica: boolean; disponible: boolean; verificado: boolean; estadoRevision?: string; fuenteDisponible?: boolean; archivos: ArchivoGestion[]; verificacion: VerificacionGestion | null; }
export interface PagoGestion { banco: string; comprobante: string; fechaPago: string; fechaPresencial: string; monto: string; }
export interface EmpresaGestion { id: number; razonSocial: string; nit: string; accesoPortal?: { numeroPatronal: string } | null; }
export interface DatosGestion {
  razonSocial: string; codigoPatronal: string | null; dependientes: number; aporte: string; complementarios: string; recargos: string;
  creadoEn?: string; presentadoEn?: string; horaPresentacionDisponible?: boolean; horaRecepcionDisponible?: boolean; codigoAsignadoInternamente?: boolean; advertencia?: string; totalCalculado?: string;
  detalles?: { ciTrabajador?: string; nombreTrabajador?: string; cargo?: string; haberBasico: string; totalGanado: string; montoAporte: string }[];
  portal?: { liquidacion: { fechaObligacionFormal: string; ufvObligacion?: { valor: number }; ufvPago?: { valor: number }; resultado: Record<string, number | string> } };
  liquidacion?: { ufvVencimiento: string; ufvLiquidacion: string; interesesMora: string; multaSobreIntereses: string; totalLiquidado: string } | null;
}
export interface DeclaracionGestion {
  id: string; codigo: string; empresaId: number; periodo: string; recibidoEn: string; diaPresentacion: string; fechaLimite: string;
  estado: EstadoDeclaracion; revision: number; total: string; datos: DatosGestion; pagoVerificado: PagoGestion | null;
  situacion: { fueraPlazo: boolean; presentacionTardia: boolean; pagoTardio: boolean; pago: string };
  requisitos: RequisitoGestion[]; impedimentos: string[]; permisos: { revisar: boolean }; funcionarioActual: string;
  verificaciones: VerificacionGestion[]; avisoRecibo?: string | null;
  parametrosPago?: { banco: string; fechaServidor: string };
  decision: { tipo: string; funcionario: string; fecha: string; motivo: string; recibo?: { id: string; numero: string; total: string; fecha: string; numeroComplementaria?: string | null; datos?: { saldo: string; af06?: object } } | null } | null;
}
export interface ConsultaGestion { registros: DeclaracionGestion[]; total: number; pagina: number; paginas: number;
  resumen: { pendientes: number; dentro: number; mora: number; aprobadas: number; rechazadas: number }; consultadoEn: string; puedeRevisar: boolean; }
export interface FiltrosGestion { q: string; categoria: string; orden: string; pagina: number; fechas: string; desde: string; hasta: string; periodo: string; empresaId?: number; estado?: string; }
export interface EventoGestion { id: string; fecha: string; usuarioId: number | null; operacion: string; resultado: string; }
