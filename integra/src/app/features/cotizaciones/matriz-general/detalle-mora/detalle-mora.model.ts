export type AccionMora = 'PLAN_DE_PAGOS' | 'NOTA_DE_AVISO' | 'NOTA_DE_CARGO' | 'PROCESO_COACTIVO';
export type CanalNotificacion = 'EMAIL' | 'WHATSAPP' | 'CIUDADANIA_DIGITAL';
export type EstadoNotificacion = 'ENVIADO' | 'SIMULADO' | 'FALLIDO' | 'PENDIENTE_INTEGRACION';

export interface DesgloseDeuda {
  capital: number;
  actualizacionUfv: number;
  intereses: number;
  multas: number;
}

export interface UltimaNotificacionResumen {
  fecha: string;
  etapaAccion: string;
  canales: CanalNotificacion[];
  estado: EstadoNotificacion;
}

export interface EmpresaMora {
  empresaId: number;
  numeroPatronal: string | null;
  nombreEmpresa: string;
  nit: string;
  tipo: string;
  ultimoPeriodoCancelado: string;
  periodosEnMora: string;
  cantidadMesesMora: number;
  montoDeuda: number;
  desgloseDeuda: DesgloseDeuda;
  periodosSinDeclarar: number;
  ufvDisponible: boolean;
  ultimaAccion: AccionMora;
  ultimaAccionNombre: string;
  diasHabilesMora: number;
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
}

export interface ConsultaDetalleMora {
  fechaCorte: string;
  resumen: ResumenMora;
  tipos: string[];
  empresas: EmpresaMora[];
}

export interface FiltrosDetalleMora {
  q?: string;
  tipo?: string;
  accion?: string;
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
