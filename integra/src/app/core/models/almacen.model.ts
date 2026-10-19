export type TipoAlmacen = 'central' | 'quirofano' | 'uti' | 'ala' | 'dispensacion' | 'publico';
export type TipoIngreso  = 'ajuste' | 'compra' | 'traspaso' | 'devolucion';
export type TipoRemision = 'dispensacion' | 'devolucion' | 'merma' | 'dano' | 'vencimiento' | 'ajuste';

export interface Almacen {
  alm_id: number;
  alm_codigo: string;
  alm_nombre: string;
  alm_ubicacion: string;
  alm_tipo: TipoAlmacen;
  alm_activo: boolean;
}

// ── Ingresos ────────────────────────────────────────────────────
export interface IngresoCabecera {
  igc_id: number;
  igc_codigo: string;
  igc_almacen_id: number;
  igc_tipo: TipoIngreso;
  igc_fecha: string;
  igc_proveedor: string;
  igc_observaciones: string;
  igc_estado: 'pendiente' | 'confirmado' | 'anulado';
}

export interface IngresoDetalle {
  igd_id: number;
  igd_cabecera_id: number;
  igd_medicamento_id: number;
  igd_cantidad: number;
  igd_lote: string;
  igd_fecha_vencimiento: string;
}

// ── Remisiones ──────────────────────────────────────────────────
export interface RemisionCabecera {
  rmc_id: number;
  rmc_codigo: string;
  rmc_almacen_id: number;
  rmc_tipo: TipoRemision;
  rmc_fecha: string;
  rmc_destino: string;
  rmc_farmacia_destino_id?: number | null;
  rmc_observaciones: string;
  rmc_estado: 'pendiente' | 'confirmada' | 'anulada';
}

export interface RemisionDetalle {
  rmd_id: number;
  rmd_cabecera_id: number;
  rmd_medicamento_id: number;
  rmd_cantidad: number;
  rmd_lote: string;
}
