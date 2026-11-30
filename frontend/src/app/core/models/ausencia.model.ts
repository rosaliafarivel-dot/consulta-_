export type TipoAusencia = 'permiso' | 'enfermedad' | 'capacitacion' | 'otro';

export interface Ausencia {
  aus_id: number;
  aus_medico_id: number;
  aus_fecha_desde: string; // YYYY-MM-DD
  aus_fecha_hasta: string; // YYYY-MM-DD, inclusive
  aus_motivo: string;
  aus_tipo: TipoAusencia;
}
