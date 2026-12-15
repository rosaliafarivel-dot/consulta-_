export interface TrabajadorPagador {
  personaId: number;
  nombre: string;
  documento: string;
  complemento: string | null;
}

export type SeleccionPagador = { tipo: 'TRABAJADOR'; personaId: number }
  | { tipo: 'OTRO'; nombre: string; documento: string; complemento?: string };

export interface RepresentantePagador {
  tipo: SeleccionPagador['tipo'];
  nombre: string;
  documento: string;
  complemento: string | null;
  version: number;
  fecha: string;
}
