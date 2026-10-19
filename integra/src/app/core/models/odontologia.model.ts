export type EstadoPiezaDental = 'sano' | 'caries' | 'obturado' | 'ausente' | 'extraccion_indicada';

export interface PiezaOdontograma {
  pieza: number;
  estado: EstadoPiezaDental;
}

export interface ConsultaOdontologica {
  cod_id: number;
  /** El backend dejó de hablar de "asegurados": la clave es la persona del padrón. */
  cod_persona_id: number | null;
  cod_reserva_id?: number | null;
  cod_nota_consulta_id?: number | null;
  cod_ci: string;
  cod_paciente: string;
  cod_odontologo_id: number | null;
  cod_odontologo_nombre: string | null;
  cod_fecha: string;
  cod_motivo: string;
  cod_diagnostico: string;
  cod_procedimientos_realizados: string | null;
  cod_odontograma: PiezaOdontograma[];
  cod_estado: string;
}
