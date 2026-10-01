export type NivelTriaje = 'I' | 'II' | 'III' | 'IV' | 'V';

export interface Triaje {
  trj_id: number;
  trj_asegurado_id: number;
  trj_fecha: string;
  trj_nivel: NivelTriaje;
  trj_color: 'rojo' | 'naranja' | 'amarillo' | 'verde' | 'azul';
  trj_motivo_ingreso: string;
  trj_medico_id: number;
  trj_estado: 'espera' | 'en_atencion' | 'observacion' | 'derivado' | 'alta';
}

export interface AtencionEmergencia {
  mrg_id: number;
  mrg_triaje_id: number;
  mrg_historia_id: number;
  mrg_medico_id: number;
  mrg_fecha_ingreso: string;
  mrg_motivo: string;
  mrg_diagnostico: string;
  mrg_procedimientos: string;
  mrg_estado_egreso: 'alta' | 'internacion' | 'cirugia' | 'uti' | 'fallecido' | 'traslado';
}
