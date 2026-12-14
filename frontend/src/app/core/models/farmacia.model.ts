export interface Medicamento {
  mdm_id: number;
  mdm_codigo: string;
  mdm_nombre_comercial: string;
  mdm_principio_activo: string;
  mdm_concentracion: string;
  mdm_forma_farmaceutica: string;
  mdm_via_administracion: string;
  mdm_grupo_terapeutico: string;
  mdm_estado: 'activo' | 'inactivo';
}

export interface Inventario {
  nvn_id: number;
  nvn_medicamento_id: number;
  nvn_farmacia_id: number;
  nvn_existencia: number;
  nvn_stock_minimo: number;
  nvn_stock_maximo: number;
  nvn_lote: string;
  nvn_fecha_vencimiento: string;
  nvn_proveedor: string;
  nvn_actualizado_en: string;
}

export interface Dispensacion {
  dsp_id: number;
  dsp_prescripcion_id: number;
  dsp_medicamento_id: number;
  dsp_farmacia_id: number;
  dsp_cantidad: number;
  dsp_fecha: string;
  dsp_farmaceutico_id: number;
  dsp_estado: 'pendiente' | 'dispensada' | 'rechazada';
}

export interface ItemPrescripcion {
  itp_medicamento_id: number | null;
  itp_medicamento_nombre: string;
  itp_dosis: string;
  itp_frecuencia: string;
  itp_duracion: string;
  itp_via: string;
  itp_cantidad_total?: string | null;
  itp_indicaciones?: string | null;
}

export interface Prescripcion {
  prs_id: number;
  prs_codigo: string;
  prs_paciente_id: number | null;
  prs_reserva_id?: number | null;
  prs_nota_consulta_id?: number | null;
  prs_paciente_nombre: string;
  prs_medico_nombre: string;
  prs_diagnostico_id: number | null;
  prs_fecha: string;
  prs_estado: 'emitida' | 'dispensada' | 'anulada';
  prs_items: ItemPrescripcion[];
}

export interface ReaccionAdversa {
  rva_id: number;
  rva_paciente: string;
  rva_medicamento_id: number;
  rva_reaccion: string;
  rva_gravedad: 'leve' | 'moderada' | 'grave';
  rva_descripcion: string;
  rva_fecha: string;
  rva_estado: 'reportado' | 'investigando' | 'cerrado';
  rva_notas_seguimiento: string;
}
