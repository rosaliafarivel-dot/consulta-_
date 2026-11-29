export interface Cama {
  cms_id: number;
  cms_numero: string;
  cms_servicio: string;
  cms_tipo: 'basica' | 'intermedia' | 'critica' | 'pediatrica' | 'neonatal';
  cms_establecimiento_id: number;
  cms_piso: number;
  cms_sala: string;
  cms_estado: 'disponible' | 'ocupada' | 'mantenimiento' | 'reservada';
}

export interface Internacion {
  ntr_id: number;
  ntr_historia_id: number;
  ntr_cama_id: number;
  ntr_medico_id: number;
  ntr_diagnostico_ingreso: string;
  ntr_fecha_ingreso: string;
  ntr_fecha_alta: string | null;
  ntr_servicio: string;
  ntr_epicrisis: string;
  ntr_estado: 'activa' | 'alta_medica' | 'alta_voluntaria' | 'traslado' | 'fallecido';
}

export interface EvolucionMedica {
  vlc_id: number;
  vlc_internacion_id: number;
  vlc_medico_id: number;
  vlc_fecha: string;
  vlc_descripcion: string;
  vlc_plan_terapeutico: string;
}
