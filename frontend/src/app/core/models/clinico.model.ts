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

export interface Prescripcion {
  prs_id: number;
  prs_historia_id: number;
  prs_medico_id: number;
  prs_fecha: string;
  prs_diagnostico_id: number;
  prs_estado: 'emitida' | 'dispensada' | 'cancelada';
  prs_items: ItemPrescripcion[];
}

export interface ConsultorExterno {
  cst_id: number;
  cst_nombre_completo: string;
  cst_especialidad_nombre: string;
  cst_especialidad_id?: number | null;
  cst_direccion: string;
  cst_edificio?: string | null;
  cst_piso_oficina?: string | null;
  cst_telefono?: string | null;
  cst_horarios?: string | null;
  cst_atencion_policlinico?: boolean;
  cst_convenio_vigente?: boolean;
  cst_activo?: boolean;
  cst_observaciones?: string | null;
}

export interface DerivacionVinculadaGarantia {
  itc_id: number;
  itc_codigo: string;
  itc_tipo_derivacion: 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA' | string;
  itc_destino: string;
  itc_medico_solicitante?: string | null;
  itc_estado: string;
  itc_respuesta?: string | null;
}

export interface CarpetaGarantiaCarnet {
  cgc_id: number;
  cgc_persona_id: number;
  cgc_reserva_id?: number | null;
  cgc_interconsulta_id?: number | null;
  cgc_numero_carpeta: string;
  cgc_estado_carpeta: 'ABIERTA' | 'ENTREGADA_PACIENTE' | 'DEVUELTA' | string;
  cgc_en_cesantia: boolean;
  cgc_carnet_retenido: boolean;
  cgc_numero_documento_carnet?: string | null;
  cgc_motivo_retencion?: string | null;
  cgc_file_detalle?: string | null;
  cgc_file_devuelto?: boolean;
  cgc_informe_recibido?: string | null;
  cgc_fecha_apertura?: string | null;
  cgc_fecha_retencion?: string | null;
  cgc_fecha_limite_retorno?: string | null;
  cgc_dias_restantes?: number | null;
  cgc_plazo_vencido?: boolean;
  cgc_fecha_devolucion?: string | null;
  cgc_observaciones?: string | null;
  pacienteNombre?: string;
  pacienteCi?: string;
  pacienteMatricula?: string | null;
  derivacionesVinculadas?: DerivacionVinculadaGarantia[];
}

export interface Interconsulta {
  itc_id: number;
  itc_paciente_id: number | null;
  itc_reserva_id?: number | null;
  itc_paciente_nombre: string;
  itc_medico_solicitante: string;
  itc_medico_id?: number | null;
  itc_especialidad_id: number;
  itc_especialidad_nombre?: string;
  itc_motivo: string;
  itc_urgente: boolean;
  itc_estado: 'pendiente' | 'aceptada' | 'rechazada' | 'resuelta';
  itc_fecha_solicitud: string;
  itc_fecha_respuesta?: string;
  /** Nota clínica del especialista al aceptar/resolver, o el motivo si fue rechazada. */
  itc_respuesta?: string;
  itc_tipo_derivacion?: 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA';
  itc_especialidad_origen_id?: number | null;
  itc_consultor_externo_id?: number | null;
  itc_consultor_externo?: ConsultorExterno | null;
  itc_documentos_adjuntos?: string;
  itc_codigo_derivacion?: string;
  itc_tipo_atencion_dm11?: 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA' | string;
  itc_numero_dm11?: string;
  itc_lugar_funciones?: string;
  itc_carpeta_garantia_id?: number | null;
  itc_destino_transferencia?: string;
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
