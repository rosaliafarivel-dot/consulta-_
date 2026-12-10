// Modelos del módulo Vehículos (flota administrativa, conductores, asignaciones y salidas/entradas).

export type TipoVehiculo = 'ambulancia' | 'automovil' | 'camioneta' | 'motocicleta' | 'furgon' | 'otro';
export type EstadoVehiculo = 'disponible' | 'asignado' | 'en_mantenimiento' | 'fuera_de_servicio';
export type CategoriaLicencia = 'A' | 'B' | 'C' | 'M';
export type EstadoConductor = 'activo' | 'inactivo';
export type EstadoAsignacion = 'activa' | 'finalizada';
export type EstadoSalida = 'en_curso' | 'finalizada';

export const TIPOS_VEHICULO: { valor: TipoVehiculo; etiqueta: string }[] = [
  { valor: 'ambulancia', etiqueta: 'Ambulancia' },
  { valor: 'automovil', etiqueta: 'Automóvil' },
  { valor: 'camioneta', etiqueta: 'Camioneta' },
  { valor: 'motocicleta', etiqueta: 'Motocicleta' },
  { valor: 'furgon', etiqueta: 'Furgón' },
  { valor: 'otro', etiqueta: 'Otro' }
];

export const ESTADOS_VEHICULO: { valor: EstadoVehiculo; etiqueta: string; tono: string }[] = [
  { valor: 'disponible', etiqueta: 'Disponible', tono: 'success' },
  { valor: 'asignado', etiqueta: 'Asignado', tono: 'primary' },
  { valor: 'en_mantenimiento', etiqueta: 'En mantenimiento', tono: 'warning' },
  { valor: 'fuera_de_servicio', etiqueta: 'Fuera de servicio', tono: 'danger' }
];

export interface Vehiculo {
  veh_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  veh_anio: number;
  veh_color: string | null;
  veh_tipo: TipoVehiculo;
  veh_numero_motor: string | null;
  veh_numero_chasis: string | null;
  veh_capacidad_pasajeros: number | null;
  veh_kilometraje: number;
  veh_estado: EstadoVehiculo;
  veh_fecha_adquisicion: string | null;
  veh_establecimiento_id: number | null;
  veh_ubicacion_lat: number | null;
  veh_ubicacion_lng: number | null;
  veh_ubicacion_actualizada_en: string | null;
}

export interface VehiculoDetalle extends Vehiculo {
  ambulancia_detalle: {
    tipo: string;
    capacidad_pacientes: number;
    equipamiento: string[];
    fecha_ultimo_mantenimiento: string | null;
    fecha_proximo_mantenimiento: string | null;
  } | null;
  asignacion_activa: { asv_id: number; asv_fecha_inicio: string; cnd_id: number; cnd_nombre_completo: string } | null;
  mantenimiento_abierto: { mtv_id: number; mtv_tipo: TipoMantenimiento; mtv_fecha_ingreso: string; tlv_nombre: string } | null;
  ultimas_salidas: {
    slv_id: number;
    slv_fecha_hora_salida: string;
    slv_destino: string;
    slv_motivo: string;
    slv_estado: EstadoSalida;
    slv_kilometraje_salida: number;
    etv_kilometraje_entrada: number | null;
  }[];
}

export interface Conductor {
  cnd_id: number;
  cnd_nombre_completo: string;
  cnd_ci: string;
  cnd_numero_licencia: string;
  cnd_categoria_licencia: CategoriaLicencia;
  cnd_fecha_vencimiento_licencia: string;
  cnd_licencia_vencida: boolean;
  cnd_telefono: string | null;
  cnd_correo: string | null;
  cnd_usuario_id?: number | null;
  cnd_usuario_nombre?: string | null;
  cnd_usuario?: string | null;
  cnd_estado: EstadoConductor;
}

export interface CuentaChoferVehiculo {
  srs_id: number;
  srs_nombre: string;
  srs_apellido: string;
  srs_usuario: string;
  srs_establecimiento_id: number | null;
}

export interface AsignacionVehiculo {
  asv_id: number;
  asv_vehiculo_id: number;
  asv_conductor_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  cnd_nombre_completo: string;
  cnd_ci: string;
  asv_fecha_inicio: string;
  asv_fecha_fin: string | null;
  asv_estado: EstadoAsignacion;
  asv_observaciones_inicio: string | null;
  asv_observaciones_cierre: string | null;
}

export interface SalidaVehiculo {
  slv_id: number;
  slv_asignacion_id: number;
  slv_vehiculo_id: number;
  slv_conductor_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  cnd_nombre_completo: string;
  cnd_categoria_licencia: string;
  slv_fecha_hora_salida: string;
  slv_kilometraje_salida: number;
  slv_destino: string;
  slv_motivo: string;
  slv_unidad_solicitante: string | null;
  slv_nombre_autoriza: string | null;
  slv_vale_combustible: string | null;
  slv_litros_combustible: number | null;
  slv_observaciones: string | null;
  slv_estado: EstadoSalida;
  etv_fecha_hora_entrada: string | null;
  etv_kilometraje_entrada: number | null;
  etv_observaciones: string | null;
  slv_total_km: number | null;
}

/** Asignación activa sin salida en curso (candidata a una nueva salida). */
export interface AsignacionDisponible {
  asv_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  veh_kilometraje: number;
  cnd_nombre_completo: string;
}

export interface ResumenVehiculos {
  total_vehiculos: number;
  por_estado: Record<EstadoVehiculo, number>;
  por_tipo: Record<string, number>;
  asignaciones_activas: number;
  salidas_en_curso: number;
  licencias_vencidas: number;
  licencias_por_vencer: number;
  dias_aviso_licencia: number;
  mantenimientos_en_proceso: number;
  mantenimientos_prolongados: number;
  dias_mantenimiento_prolongado: number;
  repuestos_stock_critico: number;
}

// ── Mantenimiento, talleres y repuestos ─────────────────────────────

export type TipoMantenimiento = 'preventivo' | 'correctivo';
export type EstadoMantenimiento = 'en_proceso' | 'finalizado';
export type TipoTaller = 'interno' | 'externo';

export interface Taller {
  tlv_id: number;
  tlv_nombre: string;
  tlv_tipo: TipoTaller;
  tlv_empresa_externa: string | null;
  tlv_especialidad: string | null;
  tlv_telefono: string | null;
  tlv_estado: 'activo' | 'inactivo';
}

export interface Repuesto {
  rpv_id: number;
  rpv_codigo: string;
  rpv_nombre: string;
  rpv_categoria: string | null;
  rpv_tipo_vehiculo: TipoVehiculo | null;
  rpv_ubicacion: string | null;
  rpv_stock_actual: number;
  rpv_stock_minimo: number;
  rpv_costo_unitario: number;
  rpv_estado: 'activo' | 'inactivo';
  rpv_stock_critico: boolean;
}

export interface Mantenimiento {
  mtv_id: number;
  mtv_vehiculo_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  mtv_taller_id: number;
  tlv_nombre: string;
  mtv_tipo: TipoMantenimiento;
  mtv_descripcion: string;
  mtv_fecha_ingreso: string;
  mtv_kilometraje_ingreso: number;
  mtv_fecha_salida: string | null;
  mtv_estado: EstadoMantenimiento;
  mtv_costo_mano_obra: number | null;
  mtv_costo_repuestos: number;
  mtv_costo_total: number;
  mtv_dias_abierto: number | null;
  mtv_prolongado: boolean;
}

export interface LineaRepuestoMantenimiento {
  rpv_id: number;
  rpv_codigo: string;
  rpv_nombre: string;
  mrv_cantidad: number;
  mrv_costo_unitario_momento: number;
  mrv_costo_linea: number;
  mrv_creado_en: string;
  registrado_por: string | null;
}

export interface MantenimientoDetalle extends Mantenimiento {
  registrado_por: string | null;
  repuestos: LineaRepuestoMantenimiento[];
}

export interface VehiculoParaMantenimiento {
  veh_id: number;
  veh_placa: string;
  veh_marca: string;
  veh_modelo: string;
  veh_kilometraje: number;
  veh_estado: EstadoVehiculo;
}
