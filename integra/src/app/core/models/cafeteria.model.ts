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
