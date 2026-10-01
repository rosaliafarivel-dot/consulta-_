export type TipoVulnerabilidad = 'abandono' | 'violencia_intrafamiliar' | 'discapacidad' | 'pobreza_extrema' | 'adulto_mayor' | 'otro';
export type EstadoCasoSocial = 'abierto' | 'en_seguimiento' | 'cerrado';
export type EstadoDerivacion = 'pendiente' | 'atendida';

export interface CasoSocialSeguimiento {
  css_id: number;
  css_caso_id: number;
  css_fecha: string;
  css_nota: string;
  css_trabajador_social: string;
}

export interface CasoSocialDerivacion {
  csd_id: number;
  csd_caso_id: number;
  csd_institucion: string;
  csd_motivo: string;
  csd_fecha: string;
  csd_estado: EstadoDerivacion;
}

export interface CasoSocial {
  cst_id: number;
  cst_asegurado_id: number;
  cst_establecimiento_id: number;
  cst_fecha_apertura: string;
  cst_motivo: string;
  cst_tipo_vulnerabilidad: TipoVulnerabilidad;
  cst_valoracion_socioeconomica: string | null;
  cst_valoracion_familiar: string | null;
  cst_trabajador_social: string;
  cst_estado: EstadoCasoSocial;
  cst_fecha_cierre: string | null;
  seguimientos: CasoSocialSeguimiento[];
  derivaciones: CasoSocialDerivacion[];
}
