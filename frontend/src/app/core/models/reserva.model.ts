/** Motivo de la inasistencia del asegurado a una cita programada. */
export type MotivoInasistencia = 'no_llego' | 'no_localizado' | 'cambio_cita' | 'fallecido' | 'otro';

/** Opciones de MotivoInasistencia con etiqueta legible, para selects/alerts de captura. */
export const OPCIONES_MOTIVO_INASISTENCIA: { valor: MotivoInasistencia; etiqueta: string }[] = [
  { valor: 'no_llego', etiqueta: 'No llegó' },
  { valor: 'no_localizado', etiqueta: 'No localizado' },
  { valor: 'cambio_cita', etiqueta: 'Cambió de cita' },
  { valor: 'fallecido', etiqueta: 'Fallecido' },
  { valor: 'otro', etiqueta: 'Otro' }
];

/** Motivo por el que un espacio de agenda quedó sin asignar (no se rellenó tras liberarse o cancelarse). */
export type MotivoNoAsignada = 'medico_ausente' | 'sin_demanda' | 'error_agenda' | 'otro';

export type ModalidadCita = 'presencial' | 'virtual';

export interface Reserva {
  rsr_id: number;
  /** Persona que se atiende (titular o beneficiario: ahora son la misma entidad). */
  rsr_persona_id: number;
  rsr_medico_id: number;
  rsr_consultorio_id: number;
  rsr_especialidad_id: number;
  rsr_establecimiento_id: number;
  rsr_planificacion_id: number | null;
  rsr_modalidad: ModalidadCita;
  rsr_fecha: string;
  rsr_hora: string;
  rsr_turno: 'mañana' | 'tarde' | 'noche';
  rsr_estado: 'pendiente' | 'confirmada' | 'atendida' | 'cancelada' | 'no_asistio';
  rsr_canal: 'web' | 'movil' | 'call_center' | 'kiosco' | 'ventanilla' | 'derivacion';
  rsr_observaciones: string;
  rsr_creado_en: string;
  /** Solo aplica cuando rsr_estado === 'no_asistio'. */
  rsr_motivo_inasistencia?: MotivoInasistencia | null;
  /** Solo aplica cuando rsr_estado === 'cancelada' y el espacio no se reasignó a otro paciente. */
  rsr_motivo_no_asignada?: MotivoNoAsignada | null;
  /** Nombre y documento de la persona; el listado del backend los incluye para no resolverlos de a uno. */
  rsr_persona_nombre?: string | null;
  rsr_persona_documento?: string | null;
  rsr_fichaje_estado?: 'ESPERA_SIGNOS' | 'ESPERA_CONSULTORIO' | 'EN_CONSULTA' | 'FINALIZADA' | null;
  rsr_fichaje_extra?: boolean;
  rsr_referencia_interconsulta_id?: number | null;
}

/** Bloque de agenda planificado: médico + consultorio + rango horario, con cupos por modalidad. */
export interface PlanificacionMedica {
  pln_id: number;
  pln_establecimiento_id: number;
  pln_especialidad_id: number;
  pln_consultorio_id: number;
  pln_medico_id: number;
  pln_fecha: string;
  pln_hora_inicio: string;
  pln_hora_fin: string;
  pln_duracion_cita_minutos: number;
  pln_cupos_presenciales: number;
  pln_cupos_presenciales_ocupados: number;
  pln_cupos_virtuales: number;
  pln_cupos_virtuales_ocupados: number;
  pln_cupos_extra?: number;
  pln_estado: 'activo' | 'suspendido';
  pln_creado_en: string;
}

/** Bloque de disponibilidad ya resuelto para "Nueva Reserva" (ver GET /planificaciones/disponibilidad). */
export interface DisponibilidadPlanificacion {
  pln_id: number;
  pln_fecha: string;
  pln_medico_id: number;
  pln_medico_nombre: string;
  pln_consultorio_id: number;
  pln_consultorio_nombre: string;
  pln_especialidad_id: number;
  pln_especialidad_nombre: string;
  pln_duracion_cita_minutos: number;
  pln_cupos_presenciales_disponibles: number;
  pln_cupos_virtuales_disponibles: number;
  pln_cupos_extra?: number;
  pln_horas: string[];
  /** Horas de `pln_horas` que ya tienen una reserva real (no cancelada) para ese médico/fecha. */
  pln_horas_ocupadas: string[];
}
