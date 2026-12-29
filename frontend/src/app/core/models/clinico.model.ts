export interface SignoVital {
  sgn_id: number;
  sgn_historia_id: number;
  sgn_fecha: string;
  sgn_peso: number;
  sgn_talla: number;
  sgn_imc: number;
  sgn_temperatura: number;
  sgn_presion_arterial: string;
  sgn_saturacion: number;
  sgn_frecuencia_cardiaca: number;
  sgn_frecuencia_respiratoria: number;
  sgn_registrado_por: string;
}

export interface HistoriaClinica {
  hst_id: number;
  hst_asegurado_id: number;
  hst_numero: string;
  hst_fecha_apertura: string;
  hst_establecimiento_id: number;
  hst_estado: 'activa' | 'cerrada';
}

export interface Diagnostico {
  dgn_id: number;
  dgn_codigo_cie10: string;
  dgn_nombre: string;
  dgn_categoria: string;
  dgn_activo: boolean;
}

/** Diagnósticos como opciones de <app-select-buscable>, ordenados por código. */
export function opcionesDiagnostico(lista: Diagnostico[]): { valor: number; etiqueta: string }[] {
  return [...lista].sort((a, b) => a.dgn_codigo_cie10.localeCompare(b.dgn_codigo_cie10))
    .map(d => ({ valor: d.dgn_id, etiqueta: `${d.dgn_codigo_cie10} — ${d.dgn_nombre}` }));
}

export interface Prescripcion {
  prs_id: number;
  prs_historia_id: number;
  prs_medico_id: number;
  prs_fecha: string;
  prs_diagnostico_id: number;
  prs_estado: 'emitida' | 'dispensada' | 'cancelada';
  prs_items: ItemPrescripcion[];
}

export interface Interconsulta {
  itc_id: number;
  itc_paciente_id: number | null;
  itc_paciente_nombre: string;
  itc_medico_solicitante: string;
  itc_medico_id?: number | null;
  itc_especialidad_id: number;
  itc_motivo: string;
  itc_urgente: boolean;
  itc_estado: 'pendiente' | 'aceptada' | 'rechazada' | 'resuelta';
  itc_fecha_solicitud: string;
  itc_fecha_respuesta?: string;
  /** Nota clínica del especialista al aceptar/resolver, o el motivo si fue rechazada. */
  itc_respuesta?: string;
}

export interface ReferenciaInterconsulta extends Interconsulta {
  itc_especialidad_nombre: string;
  itc_medico_especialidad: string;
}

export interface ItemPrescripcion {
  tms_id: number;
  tms_prescripcion_id: number;
  tms_medicamento_id: number;
  tms_dosis: string;
  tms_frecuencia: string;
  tms_duracion: string;
  tms_via_administracion: string;
  tms_observaciones: string;
}
