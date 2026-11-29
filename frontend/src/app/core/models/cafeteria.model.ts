export type CafTipoEntrega = 'mesa' | 'para_llevar';
export type CafMetodoPago = 'efectivo' | 'tarjeta' | 'transferencia';
export type CafEstadoVenta = 'pendiente' | 'en_preparacion' | 'entregado' | 'cancelado';

export interface CafCategoria {
  ctg_id: number;
  ctg_nombre: string;
  ctg_activo: boolean;
}

export interface CafArticulo {
  art_id: number;
  art_categoria_id: number;
  art_nombre: string;
  art_descripcion: string | null;
  art_imagen: string | null;
  /** Prisma serializa Decimal como string; usar Number() al calcular. */
  art_precio: string | number;
  art_stock: number;
  art_stock_minimo: number;
  art_activo: boolean;
}

export interface CafCliente {
  cli_id: number;
  cli_nombre: string;
  cli_apellido: string | null;
  cli_telefono: string | null;
  cli_email: string | null;
  cli_puntos: number;
}

export interface CafCaja {
  cja_id: number;
  cja_usuario_id: number;
  cja_monto_apertura: string | number;
  cja_estado: 'abierta' | 'cerrada';
  cja_abierta_en: string;
}

export interface CafPromocionAplicable {
  prm_id: number;
  prm_nombre: string;
  prm_tipo: 'porcentaje' | 'monto_fijo';
  prm_valor: string | number;
  descuento_calculado: string | number;
}

export interface CafItemCarrito {
  articulo: CafArticulo;
  cantidad: number;
}

export interface CafDetalleVenta {
  dtv_cantidad: number;
  articulo: { art_nombre: string };
}

export interface CafVenta {
  vnt_id: number;
  vnt_tipo_entrega: CafTipoEntrega;
  vnt_numero_mesa: string | null;
  vnt_total: string | number;
  vnt_metodo_pago: CafMetodoPago;
  vnt_estado: CafEstadoVenta;
  vnt_fecha: string;
  detalles: CafDetalleVenta[];
}

export interface CafNuevaVenta {
  items: { articuloId: number; cantidad: number }[];
  tipoEntrega: CafTipoEntrega;
  numeroMesa?: string | null;
  metodoPago: CafMetodoPago;
  clienteId?: number | null;
  promocionId?: number | null;
}

// ── Fase 2: caja, inventario, promociones y reportes ──────────────
export interface CafCajaCompleta extends CafCaja {
  cja_monto_cierre_sistema: string | null;
  cja_monto_cierre_real: string | null;
  cja_diferencia: string | null;
  cja_cerrada_en: string | null;
  cja_observaciones: string | null;
}

export interface CafResumenCaja {
  total_ventas: number;
  total_efectivo: string;
  total_tarjeta: string;
  total_transferencia: string;
  total_general: string;
}

export interface CafCierreCaja {
  caja: CafCajaCompleta;
  resumen: CafResumenCaja;
}

export type CafTipoAjuste = 'entrada' | 'salida' | 'ajuste';

export interface CafMovimiento {
  mvi_id: number;
  mvi_tipo: CafTipoAjuste | 'venta' | 'devolucion';
  mvi_cantidad: number;
  mvi_motivo: string | null;
  mvi_fecha: string;
}

export interface CafPromocion {
  prm_id: number;
  prm_nombre: string;
  prm_tipo: 'porcentaje' | 'monto_fijo';
  prm_valor: string;
  prm_articulo_id: number | null;
  prm_monto_minimo_compra: string | null;
  prm_solo_clientes_frecuentes: boolean;
  prm_fecha_inicio: string;
  prm_fecha_fin: string;
  prm_activo: boolean;
}

export interface CafReporteVentas {
  desde: string;
  hasta: string;
  total_ventas: number;
  total_general: string;
  ticket_promedio: string;
  por_dia: { dia: string; ventas: number; total: string }[];
  por_metodo: { metodo: CafMetodoPago; ventas: number; total: string }[];
  top_productos: { articulo_id: number; nombre: string; cantidad: number; total: string }[];
}

// ── Fase 3: notificaciones ────────────────────────────────────────
/** Se reparten por ROL (no por usuario): todos los de cocina ven las mismas alertas. */
export interface CafNotificacion {
  ntc_id: number;
  ntc_tipo: 'pedido_nuevo' | 'stock_bajo' | string;
  ntc_mensaje: string;
  ntc_leida: boolean;
  ntc_fecha: string;
}
