export type IinEstadoStock = 'NORMAL' | 'STOCK_BAJO' | 'SIN_STOCK';
export type IinEstadoVencimiento = 'VIGENTE' | 'PROXIMO' | 'VENCIDO' | 'SIN_VENCIMIENTO';

export interface IinCatalogos {
  partidas: { codigo: string; nombre: string }[];
  unidades: { id: number; nombre: string; sigla: string | null; tipo: string | null }[];
  grupos: string[];
  tipos_ingreso: string[];
  regionales: string[];
  almacen_defecto: string;
  almacenes: { id: number; nombre: string }[];
  almacenes_destino: { id: number; nombre: string }[];
  almacen_defecto_id: number | null;
  autorizado_por: string;
}

export interface IinProducto {
  id: number; codigo: string; nombre: string; concentracion: string | null; forma_farmaceutica: string | null;
  unidad_presentacion: string; grupo_producto: string | null; stock_minimo: number;
  partida: { codigo: string; nombre: string } | null;
}

export interface IinLoteDisponible {
  id: number; almacen: string; codigo_lote: string; fecha_vencimiento: string | null; cantidad_actual: number; precio_unitario: number;
}

export interface IinLoteInventario {
  id: number; almacen: string; codigo_lote: string; fecha_ingreso: string | null; fecha_vencimiento: string | null; cantidad_actual: number;
  precio_unitario: number; valor_actual: number; proveedor: string | null;
}

export interface IinFilaInventario extends IinProducto {
  minimo_especifico: boolean; minimos_almacen: { almacen_id: number; almacen: string; minimo: number; stock: number }[];
  stock_total: number; valor_total: number; proximo_vencimiento: string | null;
  estado_stock: IinEstadoStock; estado_vencimiento: IinEstadoVencimiento; lotes: IinLoteInventario[];
}

export interface IinInventario {
  resumen: { productos: number; con_stock: number; sin_stock: number; stock_bajo: number; vencidos: number; por_vencer: number; valor_total: number };
  total: number; pagina: number; por_pagina: number; items: IinFilaInventario[];
}

export interface IinProveedor { id: number; nombre: string; telefono: string | null; }

export interface IinNuevoIngreso {
  proveedor: { id?: number; nombre?: string; telefono?: string };
  ingreso: {
    almacen_id: number; fecha_ingreso: string; numero_remision?: string; numero_factura?: string; numero_orden_compra?: string;
    tipo_ingreso: string; observacion?: string; recibido_por: string;
  };
  items: { producto_id: number; lote: { codigo_lote: string; fecha_vencimiento?: string | null }; cantidad: number; precio_unitario: number }[];
}

export interface IinIngresoResumen {
  id: number; numero_nota: string; fecha: string; proveedor: string; tipo_ingreso: string; numero_remision: string | null;
  numero_factura: string | null; almacen: string; items: number; total: number; usuario: string | null;
}

export interface IinIngresoDetalle {
  id: number; numero_nota: string; fecha: string; almacen: string; proveedor: string; tipo_ingreso: string;
  numero_remision: string | null; numero_factura: string | null; numero_orden_compra: string | null; observacion: string | null;
  recibido_por: string; autorizado_por: string; registrado_por: string | null; total: number; total_literal: string;
  items: { partida: string | null; codigo: string; descripcion: string; forma: string | null; unidad: string; lote: string;
    vencimiento: string | null; cantidad: number; precio_unitario: number; importe: number }[];
}

export interface IinNuevaSalida {
  fecha_salida: string; almacen_id: number; unidad_id: number; numero_pedido?: string; solicitado_por: string;
  entregado_a?: string; observaciones?: string; detalle: { lote_id: number; cantidad: number }[];
}

export interface IinSalidaResumen {
  id: number; numero_salida: number; fecha: string; destino: string; numero_pedido: string | null; solicitado_por: string;
  estado: string; items: number; total: number; usuario: string | null;
}

export interface IinSalidaDetalle {
  id: number; numero_salida: number; fecha: string; almacen: string; destino: string; numero_pedido: string | null;
  solicitado_por: string; entregado_a: string | null; observaciones: string | null; estado: string; motivo_anulacion?: string | null; registrado_por: string | null;
  total: number; total_literal: string;
  items: { partida: string | null; codigo: string; descripcion: string; lote: string; vencimiento: string | null; cantidad: number;
    precio_unitario: number; importe: number }[];
}

export interface IinAjusteResumen {
  id: number; fecha: string; tipo: string; codigo: string; producto: string; lote: string; cantidad: number; valor: number; motivo: string; usuario: string | null;
}

export interface IinPagina<T> { total: number; pagina: number; por_pagina: number; items: T[]; }

export interface IinKardexFila {
  id: string; tipo: 'INGRESO' | 'SALIDA' | 'BAJA' | 'TRANSF_ENT' | 'TRANSF_SAL' | 'REEMBOLSO_INGRESO' | 'EGRESO_REEMBOLSO'; almacen: string; fecha: string | null; usuario: string | null; referencia: string; documento: string | null;
  partida: string | null; codigo: string; producto: string; forma: string | null; procedencia: string | null; lote: string;
  vencimiento: string | null; cantidad: number; precio_unitario: number; total: number;
}

export interface IinCierreResumen {
  id: number; periodo: string; fecha_desde: string; fecha_hasta: string; almacen: string; estado: string; total_items: number;
  importe_saldo_mes: number; cerrado_en: string | null; usuario: string | null;
}

export interface IinCierreDetalle {
  id?: number; producto_id: number | null; partida_codigo: string | null; codigo: string | null; descripcion: string;
  forma_farmaceutica: string | null; grupo_producto: string | null;
  saldo_anterior_cantidad: number; saldo_anterior_precio: number; saldo_anterior_importe: number;
  transferencia_cantidad: number; transferencia_precio: number; transferencia_importe: number;
  compra_local_cantidad: number; compra_local_precio: number; compra_local_importe: number;
  total_ingresos_cantidad: number; total_ingresos_precio: number; total_ingresos_importe: number;
  egreso_cantidad: number; egreso_importe: number;
  saldo_mes_cantidad: number; saldo_mes_precio: number; saldo_mes_importe: number;
}

export interface IinTotalesCierre {
  saldo_anterior_importe: number; transferencia_importe: number; compra_local_importe: number;
  total_ingresos_importe: number; egreso_importe: number; saldo_mes_importe: number;
}

export interface IinGrupoResumen extends IinTotalesCierre { grupo: string; }

export interface IinCierrePreview {
  almacen: string; periodo: string; fecha_desde: string; fecha_hasta: string; ya_cerrado: boolean; cierre_id: number | null; total_items: number;
  totales: IinTotalesCierre; resumen_grupos: IinGrupoResumen[]; detalles: IinCierreDetalle[];
}

export interface IinCierreCompleto {
  cierre: { id: number; periodo: string; fecha_desde: string; fecha_hasta: string; almacen: string; estado: string; total_items: number;
    cerrado_en: string | null; observacion: string | null; usuario: string | null; totales: IinTotalesCierre };
  detalles: IinCierreDetalle[]; resumen_grupos: IinGrupoResumen[];
}

export interface IinProductoCierre {
  periodo: string; producto: { id: number; codigo: string; nombre: string };
  calculo: IinCierreDetalle;
  ingresos: { fecha: string; tipo: string; numero_nota: string | null; lote: string; proveedor: string | null; cantidad: number; importe: number }[];
  egresos: { fecha: string; numero_salida: number | null; destino: string; lote: string; cantidad: number; importe: number }[];
  stock_actual: { cantidad: number; importe_estimado: number }; nota: string;
}

export interface IinNuevaTransferencia { fecha: string; origen_id: number; destino_id: number; observaciones?: string; detalle: { lote_id: number; cantidad: number }[]; }

export interface IinTransferenciaResumen {
  id: number; numero: number; fecha: string; origen_id: number; origen: string; destino_id: number; destino: string; estado: string;
  items: number; total: number; usuario: string | null; puede_anular: boolean;
}

export interface IinTransferenciaDetalle {
  id: number; numero: number; fecha: string; origen: string; destino: string; observaciones: string | null; estado: string;
  motivo_anulacion: string | null; registrado_por: string | null; total: number; total_literal: string;
  items: { partida: string | null; codigo: string; descripcion: string; lote: string; vencimiento: string | null; cantidad: number; precio_unitario: number; importe: number }[];
}

export interface IinAccesos {
  estricto: boolean;
  almacenes: { id: number; nombre: string }[];
  usuarios: { id: number; nombre: string; usuario: string; rol: string; almacen_ids: number[] }[];
}

export interface IinReembolsoDetalle {
  id?: number; producto_id: number; codigo: string; producto: string; forma: string | null; unidad: string;
  referencia: string; cantidad: number; precio_unitario: number; importe: number;
}
export interface IinReembolsoConsolidado {
  producto_id: number; codigo: string; producto: string; cantidad: number; importe: number; facturas: number; cpp: number;
}
export interface IinReembolso {
  id: number; numero: string; almacen_id: number; almacen: string; fecha: string; responsable: string;
  observacion: string | null; total: number; total_literal: string; detalles: IinReembolsoDetalle[]; consolidados: IinReembolsoConsolidado[];
}
export interface IinNuevoReembolso {
  almacen_id: number; fecha: string; responsable: string; observacion?: string;
  items: { producto_id: number; referencia: string; cantidad: number; precio_unitario: number }[];
}
