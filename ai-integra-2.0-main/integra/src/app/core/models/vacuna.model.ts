export type EstadoVacuna = 'activo' | 'inactivo';
export type EstadoAplicacionVacuna = 'aplicada' | 'anulada';

export interface Vacuna {
  vac_id: number;
  vac_nombre: string;
  vac_fabricante: string;
  vac_enfermedad_prevenida: string;
  vac_dosis_requeridas: number;
  vac_estado: EstadoVacuna;
}

export interface AplicacionVacuna {
  apv_id: number;
  /** El backend dejó de hablar de "asegurados": la clave es la persona del padrón. */
  apv_persona_id: number | null;
  apv_ci: string;
  apv_paciente: string;
  apv_vacuna_id: number;
  apv_vacuna_nombre?: string;
  apv_dosis_numero: number;
  apv_fecha_aplicacion: string;
  apv_lote: string;
  apv_sitio_aplicacion: string | null;
  apv_establecimiento_id: number | null;
  apv_aplicado_por: string;
  apv_reaccion_adversa: string | null;
  apv_estado: EstadoAplicacionVacuna;
}
