import type { Establecimiento } from '../models/medico.model';

export function esSedeLaPaz(sede?: Establecimiento | null): boolean {
  return !!sede && sede.stb_id > 0 && sede.stb_departamento?.trim().toUpperCase() === 'LA PAZ';
}
