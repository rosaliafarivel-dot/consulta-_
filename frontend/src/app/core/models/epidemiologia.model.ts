export type TipoNotificacion = 'inmediata' | 'semanal';
export type EstadoNotificacion = 'notificada' | 'confirmada' | 'descartada';

export interface EnfermedadNotificable {
  enn_id: number;
  enn_codigo_cie10: string;
  enn_nombre: string;
  enn_tipo_notificacion: TipoNotificacion;
  enn_activo: boolean;
}

export interface NotificacionEpidemiologica {
  noe_id: number;
  noe_asegurado_id: number | null;
  noe_ci: string;
  noe_paciente: string;
  noe_enfermedad_id: number;
  noe_enfermedad_nombre?: string;
  noe_enfermedad_codigo_cie10?: string;
  noe_fecha_diagnostico: string;
  noe_establecimiento_id: number | null;
  noe_medico_id: number | null;
  noe_origen_tipo: string | null;
  noe_origen_id: number | null;
  noe_estado: EstadoNotificacion;
  noe_observaciones: string | null;
  noe_creado_en: string;
}
