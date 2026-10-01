export interface Quirofano {
  qrf_id: number;
  qrf_nombre: string;
  qrf_establecimiento_id: number;
  qrf_tipo_cirugia: string;
  qrf_estado: 'disponible' | 'en_uso' | 'mantenimiento';
  qrf_activo: boolean;
  eliminado?: boolean;
}

export interface Cirugia {
  crg_id: number;
  crg_historia_id: number;
  crg_quirofano_id: number;
  crg_medico_cirujano_id: number;
  crg_anestesiologo_id: number;
  crg_fecha_programada: string;
  crg_tipo_cirugia: 'ambulatoria' | 'menor' | 'mayor' | 'emergencia' | 'programada';
  crg_procedimiento: string;
  crg_diagnostico: string;
  crg_estado: 'programada' | 'en_proceso' | 'completada' | 'cancelada';
}
