export type TipoAlmacen = 'central' | 'enfermeria' | 'quirofano' | 'uti' | 'ala' | 'dispensacion' | 'publico';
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
  igd_costo_unitario?: number;
  igd_ubicacion_rack?: string;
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

// ── Stock por lote, kardex, transferencias y proveedores ────────
export type EstadoLote = 'vigente' | 'por_vencer' | 'vencido';

export interface LoteAlmacen {
  lta_id: number;
  lta_almacen_id: number;
  almacen: string | null;
  lta_medicamento_id: number;
  medicamento: string | null;
  medicamento_codigo: string | null;
  proveedor: string | null;
  lta_lote: string;
  lta_cantidad_inicial: number;
  lta_existencia: number;
  lta_costo_unitario: number;
  valor: number;
  lta_fecha_fabricacion: string | null;
  lta_fecha_vencimiento: string;
  dias_para_vencer: number;
  estado: EstadoLote;
  lta_ubicacion_rack: string;
}

export interface ResumenStock {
  unidades: number;
  valor_total: number;
  lotes: number;
  medicamentos: number;
  lotes_vencidos: number;
  unidades_vencidas: number;
  valor_vencido: number;
  lotes_por_vencer: number;
  unidades_por_vencer: number;
  valor_por_vencer: number;
  bajo_minimo: number;
  transferencias_en_transito: number;
}

export interface ReporteVencimientos {
  dias: number;
  vencidos: LoteAlmacen[];
  por_vencer: LoteAlmacen[];
  valor_en_riesgo: number;
}

export interface MovimientoKardex {
  mva_id: number;
  mva_fecha: string;
  tipo: string;
  tipo_label: string;
  documento: string;
  almacen: string;
  lote: string | null;
  vencimiento: string | null;
  ingreso: number;
  salida: number;
  saldo: number;
  usuario: string;
  observaciones: string;
}

export interface Kardex {
  medicamento: { mdm_id: number; mdm_codigo: string; mdm_nombre_comercial: string };
  saldo_inicial: number;
  saldo_final: number;
  total_ingresos: number;
  total_salidas: number;
  movimientos: MovimientoKardex[];
}

export type EstadoTransferencia = 'pendiente' | 'en_transito' | 'completada' | 'anulada';

export interface TransferenciaCabecera {
  trc_id: number;
  trc_codigo: string;
  trc_fecha: string;
  trc_almacen_origen_id: number;
  origen: string | null;
  trc_almacen_destino_id: number;
  destino: string | null;
  trc_usuario: string;
  trc_observaciones: string;
  trc_estado: EstadoTransferencia;
  trc_despachada_en: string | null;
  trc_despachada_por: string;
  trc_recibida_en: string | null;
  trc_recibida_por: string;
  trc_anulada_en: string | null;
  trc_anulada_por: string;
  trc_motivo_anulacion: string;
  lineas?: number;
  unidades?: number;
  faltantes?: number;
}

export interface TransferenciaDetalle {
  trt_id: number;
  trt_medicamento_id: number;
  medicamento: string;
  lote: string | null;
  vencimiento: string | null;
  trt_cantidad: number;
  trt_cantidad_recibida: number;
  faltante: number;
  trt_costo_unitario: number;
  subtotal: number;
}

export interface Transferencia extends TransferenciaCabecera {
  detalles: TransferenciaDetalle[];
}

export interface Proveedor {
  prv_id: number;
  prv_nombre: string;
  prv_direccion: string;
  prv_telefono: string;
  prv_correo: string;
  prv_activo: boolean;
}

export interface MotivoBaja { codigo: string; etiqueta: string; }

export interface BajaCabecera {
  baj_id: number;
  baj_codigo: string;
  baj_fecha: string;
  baj_almacen_id: number;
  almacen: string | null;
  baj_motivo: string;
  motivo_label: string;
  baj_observaciones: string;
  baj_usuario: string;
  lineas: number;
  unidades: number;
  valor: number;
}

export interface BajaDetalle {
  bjd_id: number;
  bjd_medicamento_id: number;
  medicamento: string;
  lote: string;
  vencimiento: string;
  bjd_cantidad: number;
  bjd_costo_unitario: number;
  subtotal: number;
}

export interface Baja extends BajaCabecera { detalles: BajaDetalle[]; }

export interface StockMinimo {
  smn_id: number;
  smn_almacen_id: number;
  almacen: string | null;
  smn_medicamento_id: number;
  medicamento: string | null;
  medicamento_codigo: string | null;
  smn_minimo: number;
  smn_maximo: number | null;
}

export interface FilaReposicion extends StockMinimo {
  existencia_utilizable: number;
  faltante: number;
  cantidad_sugerida: number;
  sin_stock: boolean;
  origen_sugerido: { id: number; nombre: string; disponible: number } | null;
  cantidad_transferible: number;
}

export type EstadoInventario = 'programado' | 'abierto' | 'cerrado' | 'anulado';

export interface ResumenInventario {
  lineas: number;
  contadas: number;
  sin_contar: number;
  con_diferencia: number | null;
  faltante_unidades: number | null;
  sobrante_unidades: number | null;
  valor_faltante: number | null;
  valor_sobrante: number | null;
}

export interface InventarioFisicoCabecera {
  ifc_id: number;
  ifc_codigo: string;
  ifc_fecha: string;
  ifc_almacen_id: number;
  almacen: string | null;
  ifc_estado: EstadoInventario;
  ifc_periodo_mes: string | null;
  ifc_fecha_programada: string | null;
  ifc_ciego: boolean;
  ifc_observaciones: string;
  ifc_usuario: string;
  ifc_cerrado_en: string | null;
  ifc_cerrado_por: string;
  resumen: ResumenInventario;
}

export interface InventarioFisicoDetalle {
  ifd_id: number;
  ifd_lote_id: number;
  ifd_medicamento_id: number;
  medicamento: string;
  medicamento_codigo: string;
  lote: string;
  vencimiento: string;
  rack: string;
  ifd_existencia_sistema: number | null;
  ifd_existencia_contada: number | null;
  diferencia: number | null;
  valor_diferencia: number | null;
  ifd_observaciones: string;
}

export interface InventarioFisico extends InventarioFisicoCabecera { detalles: InventarioFisicoDetalle[]; }

export interface ConsultaCodigo {
  tipo: 'lote' | 'medicamento';
  codigo: string;
  medicamento: string | null;
  medicamento_codigo: string | null;
  total_existencia: number;
  existencia_utilizable: number;
  proximo_vencimiento: string | null;
  lotes: LoteAlmacen[];
}

export interface EventoBitacora {
  bta_id: number;
  bta_fecha: string;
  bta_usuario_id: number | null;
  bta_usuario: string;
  bta_accion: string;
  bta_entidad: string;
  bta_entidad_id: number | null;
  bta_documento: string;
  bta_almacen_id: number | null;
  bta_resumen: string;
  bta_datos: unknown;
  bta_origen: 'integra' | 'nsiaf';
  bta_ip: string;
}

export interface PaginaBitacora {
  data: EventoBitacora[];
  total: number;
  pagina: number;
  tamano: number;
  paginas: number;
}

export interface FiltrosBitacoraDisponibles {
  acciones: string[];
  entidades: string[];
  usuarios: string[];
  origenes: string[];
}
