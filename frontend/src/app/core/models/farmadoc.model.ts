export type EstadoMovimiento = 'borrador' | 'enviado' | 'validado' | 'rechazado';
export type EstadoEnvio = 'enviado' | 'pendiente' | 'atrasado';
export type ModuloFarmadoc = 'organizacion' | 'catalogo_insumos' | 'movimientos' | 'reportes' | 'notificaciones';
export type AccionPermiso = 'ver' | 'crear' | 'editar' | 'eliminar';
export type PermisosModulo = Record<AccionPermiso, boolean>;
export type MatrizPermisos = Record<ModuloFarmadoc, PermisosModulo>;

export const MODULOS_FARMADOC: { clave: ModuloFarmadoc; nombre: string }[] = [
  { clave: 'organizacion', nombre: 'Organización' },
  { clave: 'catalogo_insumos', nombre: 'Catálogo de insumos' },
  { clave: 'movimientos', nombre: 'Movimientos mensuales' },
  { clave: 'reportes', nombre: 'Reportes' },
  { clave: 'notificaciones', nombre: 'Notificaciones' }
];

export const ACCIONES_PERMISO: { clave: AccionPermiso; nombre: string }[] = [
  { clave: 'ver', nombre: 'Ver' },
  { clave: 'crear', nombre: 'Crear' },
  { clave: 'editar', nombre: 'Editar' },
  { clave: 'eliminar', nombre: 'Eliminar' }
];

export interface MisPermisos {
  rol: string;
  permisos: MatrizPermisos;
  sucursal_id: number | null;
  debe_cambiar_password: boolean;
  ver_todos: boolean;
}

export interface FarmadocDepartamento {
  fdd_id: number;
  fdd_nombre: string;
  fdd_descripcion: string | null;
  fdd_activo: boolean;
  fdd_creado_en: string;
  fdd_sucursales_activas: number;
}

export interface FarmadocSucursal {
  fds_id: number;
  fds_nombre: string;
  fds_direccion: string | null;
  fds_departamento_id: number;
  fds_departamento_nombre: string | null;
  fds_activo: boolean;
  fds_creado_en: string;
}

export interface FarmadocCategoria {
  fdc_id: number;
  fdc_nombre: string;
  fdc_activo: boolean;
}

export interface FarmadocInsumo {
  fdi_id: number;
  fdi_nombre: string;
  fdi_categoria_id: number;
  fdi_categoria_nombre: string | null;
  fdi_unidad_medida: string;
  fdi_stock_minimo: number;
  fdi_activo: boolean;
}

export interface FarmadocMovimiento {
  fdm_id: number;
  fdm_sucursal_id: number;
  fdm_sucursal_nombre: string | null;
  fdm_departamento_nombre: string | null;
  fdm_mes: number;
  fdm_anio: number;
  fdm_estado: EstadoMovimiento;
  fdm_fecha_envio: string | null;
  fdm_comentario_rechazo: string | null;
  fdm_creado_por_id: number;
  fdm_creado_por_nombre: string | null;
  fdm_validado_por_id: number | null;
  fdm_validado_por_nombre: string | null;
  fdm_validado_en: string | null;
  fdm_creado_en: string;
}

export interface FarmadocLinea {
  fdl_insumo_id: number;
  fdi_nombre: string;
  fdi_categoria_nombre: string | null;
  fdi_unidad_medida: string;
  fdi_stock_minimo: number;
  fdl_saldo_anterior: number;
  fdl_ingresos: number;
  fdl_egresos: number;
  fdl_saldo_actual: number;
}

export interface SucursalOpcion { fds_id: number; fds_nombre: string; }

export interface CargaMovimiento {
  mes: number;
  anio: number;
  sucursales: SucursalOpcion[];
  sucursal: SucursalOpcion | null;
  movimiento: FarmadocMovimiento | null;
  lineas: FarmadocLinea[];
  editable: boolean;
  mensaje: string | null;
}

export interface GuardarCargaPayload {
  accion: 'guardar_borrador' | 'enviar';
  sucursalId: number;
  mes: number;
  anio: number;
  lineas: { insumoId: number; ingresos: number; egresos: number }[];
}

export interface HistorialMovimiento extends FarmadocMovimiento {
  fdm_total_lineas: number;
  fdm_total_ingresos: number;
  fdm_total_egresos: number;
}

export interface Historial {
  anio: number;
  mes: number | null;
  sucursal: SucursalOpcion | null;
  sucursales: SucursalOpcion[];
  movimientos: HistorialMovimiento[];
}

export interface DetalleMovimiento {
  movimiento: FarmadocMovimiento;
  lineas: FarmadocLinea[];
}

export interface DashboardSucursal {
  fds_id: number;
  fds_nombre: string;
  fds_departamento_id: number;
  fdd_nombre?: string;
  estado: EstadoEnvio;
}

export interface DashboardDepartamento {
  fdd_id: number;
  fdd_nombre: string;
  enviado: number;
  pendiente: number;
  atrasado: number;
  sucursales: DashboardSucursal[];
}

export interface Dashboard {
  mes: number;
  anio: number;
  mes_nombre: string;
  ya_paso_el_cierre: boolean;
  totales: Record<EstadoEnvio, number>;
  departamentos: DashboardDepartamento[];
  detalle_departamento: Record<EstadoEnvio, number>;
  sucursales: DashboardSucursal[];
}

export interface FarmadocNotificacion {
  fdn_id: number;
  fdn_tipo: string | null;
  fdn_mensaje: string;
  fdn_url_destino: string | null;
  fdn_leida: boolean;
  fdn_creado_en: string;
}

export interface ListaNotificaciones {
  no_leidas: number;
  notificaciones: FarmadocNotificacion[];
}

export interface RolFarmadoc {
  rls_id: number;
  rls_nombre: string;
  rls_codigo: string;
  solo_lectura: boolean;
  permisos: MatrizPermisos;
}

// ── Mapa de inicio ──────────────────────────────────────────────
export interface MapaSucursal {
  fds_id: number;
  fds_nombre: string;
  fds_direccion: string | null;
  /** Estado del reporte del mes en curso; null = todavía sin movimiento cargado. */
  fds_estado_periodo: EstadoMovimiento | null;
}
export interface MapaDepartamento {
  fdd_id: number;
  fdd_nombre: string;
  sucursales: MapaSucursal[];
}
export interface MapaSucursales {
  periodo: { mes: number; anio: number };
  departamentos: MapaDepartamento[];
}

/** Existencia de un insumo en una sucursal: saldo de cierre de su último reporte enviado/validado. */
export interface StockInsumo {
  fdi_id: number;
  fdi_nombre: string;
  fdi_categoria: string;
  fdi_unidad_medida: string;
  fdi_stock_minimo: number;
  fdl_ingresos: number;
  fdl_egresos: number;
  fdl_saldo_actual: number;
  bajo_minimo: boolean;
}
export interface StockSucursal {
  fds_id: number;
  fds_nombre: string;
  /** null = la sucursal todavía no tiene ningún reporte enviado ni validado. */
  periodo: { mes: number; anio: number } | null;
  estado: EstadoMovimiento | null;
  insumos: StockInsumo[];
}
