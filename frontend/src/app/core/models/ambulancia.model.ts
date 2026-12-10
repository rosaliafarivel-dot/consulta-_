export type TipoAmbulancia = 'basica' | 'avanzada';
export type EstadoAmbulancia = 'disponible' | 'en_servicio' | 'mantenimiento' | 'fuera_servicio';
export type TipoPersonalAmbulancia = 'chofer' | 'chofer_paramedico' | 'paramedico' | 'otro';

export const DIAS_SEMANA = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'] as const;
export type DiaSemana = typeof DIAS_SEMANA[number];

export interface Ambulancia {
  amb_id: number;
  amb_placa: string;
  amb_marca: string;
  amb_modelo: string;
  amb_anio: number;
  amb_tipo: TipoAmbulancia;
  amb_establecimiento_id: number;
  amb_estado: EstadoAmbulancia;
  amb_numero_chasis: string | null;
  amb_numero_motor: string | null;
  amb_capacidad_pacientes: number;
  amb_equipamiento: string[];
  amb_kilometraje: number | null;
  amb_fecha_adquisicion: string | null;
  amb_fecha_ultimo_mantenimiento: string | null;
  amb_fecha_proximo_mantenimiento: string | null;
  amb_ubicacion_lat: number | null;
  amb_ubicacion_lng: number | null;
  amb_ubicacion_actualizada_en: string | null;
}

export interface PersonalAmbulancia {
  pam_id: number;
  pam_ci: string;
  pam_nombre: string;
  pam_apellido_paterno: string;
  pam_apellido_materno: string;
  pam_tipo: TipoPersonalAmbulancia;
  pam_especialidad: string | null;
  pam_licencia_conducir: string | null;
  pam_telefono: string | null;
  pam_establecimiento_id: number;
  pam_estado: 'activo' | 'inactivo';
}

export interface AmbulanciaProgramacion {
  apg_id: number;
  apg_ambulancia_id: number | null;
  apg_vehiculo_id?: number | null;
  veh_placa?: string | null;
  veh_marca?: string | null;
  veh_modelo?: string | null;
  veh_tipo?: string | null;
  apg_dia_semana: DiaSemana;
  apg_fecha?: string | null;
  apg_hora_inicio: string;
  apg_hora_fin: string;
  apg_destino?: string | null;
  apg_motivo?: string | null;
  apg_personal_ids: number[];
  apg_activo: boolean;
}

export type TipoServicioAmbulancia = 'emergencia' | 'traslado_interhospitalario' | 'traslado_programado' | 'otro';
export type EstadoServicioAmbulancia = 'en_curso' | 'completado' | 'cancelado';

/** Salida real de una ambulancia a un servicio (emergencia atendida, traslado, etc.). */
export interface ServicioAmbulancia {
  sva_id: number;
  sva_ambulancia_id: number;
  sva_vehiculo_id?: number | null;
  sva_ambulancia_placa: string | null;
  sva_personal_id: number | null;
  sva_personal_nombre: string | null;
  sva_tipo_servicio: TipoServicioAmbulancia;
  sva_paciente: string;
  sva_ci: string | null;
  sva_triaje_id: number | null;
  sva_origen: string;
  sva_destino: string;
  sva_fecha_salida: string;
  sva_fecha_llegada: string | null;
  sva_estado: EstadoServicioAmbulancia;
  sva_observaciones: string | null;
}
