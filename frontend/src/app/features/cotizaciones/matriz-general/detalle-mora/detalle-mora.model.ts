export type AccionMora = 'MORA_INICIAL' | 'PLAN_DE_PAGOS' | 'NOTA_DE_AVISO' | 'NOTA_DE_CARGO' | 'PROCESO_COACTIVO';
export type EstadoPrincipalMora = AccionMora | 'CONGELAMIENTO';
export const NOMBRES_ESTADO_MORA: Record<EstadoPrincipalMora, string> = {
  MORA_INICIAL: 'Mora inicial',
  NOTA_DE_AVISO: 'Nota de Aviso',
  NOTA_DE_CARGO: 'Nota de Cobro',
  PROCESO_COACTIVO: 'Informe Coactivo',
  PLAN_DE_PAGOS: 'Plan de Pagos',
  CONGELAMIENTO: 'Congelamiento jurídico'
};
export type EtapaNotificable = 'NOTA_DE_AVISO' | 'NOTA_DE_CARGO';
export type DocumentoCobranza = 'aviso' | 'cargo' | 'informe';
export type VistaEmpresaMora = 'resumen' | 'periodos' | 'notas' | 'historico' | 'planes' | 'juridico';
export type FiltroPeriodoMora = 'TODOS' | 'PENDIENTES' | 'REGULARIZADOS' | 'ACTUACIONES' | AccionMora;
export interface ActuacionMora {
  tipo: DocumentoCobranza | null;
  estado: 'HABILITADA' | 'EN_PLAZO' | 'SIN_LIQUIDACION' | 'SIN_SALDO' | 'SEGUIMIENTO' | 'CONGELADO';
  fecha: string | null;
  dias: number | null;
}
export type CanalNotificacion = 'EMAIL' | 'WHATSAPP' | 'CIUDADANIA_DIGITAL';
export type EstadoNotificacion = 'ENVIADO' | 'SIMULADO' | 'FALLIDO' | 'PENDIENTE_INTEGRACION';

export interface DesgloseDeuda {
  capital: number;
  actualizacionUfv: number;
  intereses: number;
  multas: number;
  gastosJudiciales: number;
  pagos: number;
}

export interface PeriodoMora {
  periodo: string;
  vencimiento: string;
  ingresoMora: string;
  fechaLiquidacion: string;
  diasAntiguedad: number;
  etapa: AccionMora;
  estado: string;
  tipoCalculo: 'REAL' | 'REFERENCIAL' | 'INSUFICIENTE';
  planillaDeclarada: boolean;
  planillaId: number | null;
  planillaReferencia: string | null;
  codigoPlanilla: string | null;
  capital: number | null;
  pagos: number;
  total: number | null;
  actualizacionUfv?: number;
  intereses?: number;
  multas?: number;
  gastosJudiciales?: number;
  ufvVencimiento: number | null;
  ufvLiquidacion: number | null;
  fechaUfv: string;
  tasa: number;
  congelado: boolean;
  actuacion?: ActuacionMora;
  notificacionRestringida?: boolean;
  cargoHabilitadoDesde: string | null;
  informeHabilitadoDesde?: string | null;
  aviso: { numeroNota: string; fechaEmision: string; estado: string } | null;
  cargo: { numeroNota: string; fechaEmision: string; estado: string } | null;
  informe: { numeroInforme: string; fechaEmision: string; estadoProceso: string; observaciones: string | null } | null;
}

export interface CorteMora {
  id: number;
  fecha: string;
  revision: number;
  motivo: string;
  total: number;
  actualizado: number;
  congelado: number;
  completo: boolean;
  registrado: string;
  totalFiltrado: number | null;
  filtroCompleto: boolean;
  cantidadPeriodos: number;
  desglose: DesgloseDeuda;
  congeladoFiltrado: number | null;
}

export interface DetalleCorteMora extends Omit<CorteMora, 'totalFiltrado' | 'filtroCompleto' | 'cantidadPeriodos' | 'desglose' | 'congeladoFiltrado'> {
  periodos: PeriodoMora[];
}

export interface CongelamientoMora {
  id: number;
  fecha: string;
  registrado: string;
  motivo: string;
  referencia: string | null;
  responsable: string;
  nombreArchivo: string | null;
  informeCoactivo?: { id: number; numeroInforme: string } | null;
  corteId: number;
  total: number;
  periodos: string[];
  importesPorPeriodo?: Record<string, number>;
}

export interface VistaPreviaCongelamiento {
  corteId: number;
  informeId: number;
  fecha: string;
  total: number;
  alcance: string;
  periodos: PeriodoMora[];
}

export interface UltimaNotificacionResumen {
  fecha: string;
  etapaAccion: string;
  canales: CanalNotificacion[];
  estado: EstadoNotificacion;
}

export interface EmpresaArchivoMora {
  empresaId: number;
  numeroPatronal: string | null;
  nombreEmpresa: string;
  nit: string;
}

export interface InformeMora {
  id: number;
  numeroInforme: string;
  etapa: string;
  fechaEmision: string;
  observaciones: string | null;
  detallePeriodos: string | null;
  usuarioId: number | null;
}

export interface EmpresaMora extends EmpresaArchivoMora {
  tipo: string;
  ultimoPeriodoCancelado: string;
  periodosEnMora: string;
  cantidadMesesMora: number;
  primerPeriodoMora: string | null;
  estadoPrincipal: EstadoPrincipalMora | null;
  montoDeuda: number;
  montoActualizable: number;
  montoCongelado: number;
  deudaCompleta: boolean;
  ultimaActualizacion: string | null;
  detallePeriodos: PeriodoMora[];
  pendientes: { periodo: string; vencimiento: string; ingresoMora: string; planillaDeclarada: boolean }[];
  pagados?: { periodo: string; fechaPago: string | null }[];
  actuacionesHabilitadas?: number;
  convenios?: { id: number; numero: string; estado: string; estadoSeguimiento: string; fecha: string; saldo: number; cuotasVencidas: number }[];
  congelamientos: CongelamientoMora[];
  etapas: EstadoPrincipalMora[];
  informes: InformeMora[];
  informesCongelables: InformeMora[];
  desgloseDeuda: DesgloseDeuda;
  periodosSinDeclarar: number;
  ufvDisponible: boolean;
  ultimaAccion: AccionMora;
  ultimaAccionNombre: string;
  documentoEmitido: boolean;
  fechaUltimaAccion: string | null;
  correo?: string | null;
  celular?: string | null;
  primerVencimientoMora?: string | null;
  ultimaNotificacion?: UltimaNotificacionResumen | null;
}

export interface ResumenMora {
  totalEmpresasEnMora: number;
  empresasConNotaAviso: number;
  empresasConNotaCargo: number;
  empresasEnProcesoCoactivo: number;
  empresasEnPlanPagos: number;
  empresasCongeladas: number;
}

export interface ConsultaDetalleMora {
  pagina: number;
  paginas: number;
  total: number;
  fechaCorte: string;
  resumen: ResumenMora;
  distribucion: Record<EstadoPrincipalMora, number>;
  totalDistribucion: number;
  tipos: string[];
  empresas: EmpresaMora[];
  puedeCongelar: boolean;
}

export interface FiltrosDetalleMora {
  pagina?: number;
  registradas?: string;
  q?: string;
  tipo?: string;
  accion?: string;
  principal?: EstadoPrincipalMora;
}

export interface NotificacionMoraRegistro {
  id: number;
  empresaId: number;
  etapaAccion: string;
  canal: CanalNotificacion;
  destinatario: string;
  periodosReferencia: string;
  asunto: string;
  mensaje: string;
  estado: EstadoNotificacion;
  proveedor: string;
  errorDetalle: string | null;
  esAutomatico: boolean;
  usuarioId: number | null;
  enviadoEn: string;
  whatsappUrl: string | null;
}

export interface CanalVistaPrevia {
  canal: CanalNotificacion;
  destinatario: string | null;
  habilitado: boolean;
  proximamente: boolean;
}

export interface VistaPreviaNotificacion {
  empresaId: number;
  etapaAccion: AccionMora;
  notificable: boolean;
  etapas: EtapaNotificable[];
  canales: CanalVistaPrevia[];
  asunto: string;
  mensaje: string;
}

export interface ResultadoBarridoAutomatico {
  evaluadas: number;
  enviadas: number;
  simuladas: number;
  omitidasPorDuplicado: number;
  fallidas: number;
  soloSimulacion: boolean;
}

export interface ResultadoNotificacionManual {
  empresaId: number;
  etapaAccion: AccionMora;
  resultados: {
    canal: CanalNotificacion;
    resultado: string;
    mensaje?: string;
    whatsappUrl?: string | null;
    notificacion?: NotificacionMoraRegistro;
  }[];
  whatsappUrl: string | null;
}
