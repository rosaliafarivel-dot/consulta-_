export type EstadoActivo = 'NUEVA_ADQUISICION' | 'ASIGNACION' | 'TRANSFERENCIA' | 'MANTENIMIENTO' | 'DEVUELTO' | 'EN_SALIDA' | 'BAJA';
export type CalidadActivo = 'BUENO' | 'REGULAR' | 'MALO';
export type TipoAsignacion = 'ASIGNACION' | 'NUEVA_ADQUISICION' | 'TRANSFERENCIA' | 'MANTENIMIENTO';
export type MotivoSalida = 'MANTENIMIENTO' | 'REPARACION_EXTERNA' | 'PRESTAMO_EVENTO' | 'CALIBRACION' | 'OTRO';
export type NombreCatalogo = 'categorias' | 'zonas' | 'areas';

export interface ActivoCatalogoItem {
  id: number;
  nombre: string;
  ubicacion?: string | null;
  observaciones?: string | null;
}

export interface ActivoCustodio {
  id: number;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  ci: string | null;
  cargo: string;
  modalidad: string | null;
  fechaNacimiento: string | null;
  fechaRegistro: string | null;
  observaciones: string | null;
  activo: boolean;
  usuarioId: number | null;
  areaId: number | null;
  area: string | null;
}

export interface ActivoFijo {
  fotoId?: number;
  fechaAsignacion?: string | null;
  id: number;
  codigo: string;
  nombre: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  calidad: CalidadActivo;
  descripcion: string | null;
  categoriaId: number | null;
  categoria: string | null;
  zonaId: number | null;
  zona: string | null;
  estado: EstadoActivo;
  fechaAlta: string;
  fechaTransferencia: string | null;
  fechaBaja: string | null;
  motivoBaja: string | null;
  asignacionVigenteId: number | null;
  custodio: ActivoCustodio | null;
}

export interface ActivoAsignacion {
  id: number;
  activoId: number;
  custodioId: number;
  custodio: ActivoCustodio | null;
  custodioAnterior: string | null;
  /** `DEVOLUCION` = el activo volvió a Activos Fijos (lo registra el sistema, no se elige). */
  tipo: TipoAsignacion | 'DEVOLUCION' | null;
  observaciones: string | null;
  fechaAsignacion: string;
  fechaDevolucion: string | null;
}

export interface ActivoSalida {
  id: number;
  activoId: number;
  activo: { id: number; codigo: string; nombre: string; serie: string | null; descripcion: string | null; custodio: ActivoCustodio | null } | null;
  motivo: MotivoSalida;
  destino: string | null;
  fechaSalida: string;
  fechaRetornoEstimada: string | null;
  fechaRetornoReal: string | null;
  estadoAnterior: EstadoActivo | null;
  observaciones: string | null;
  registradoPor: string | null;
  abierta: boolean;
  vencida: boolean;
}

export interface ActivoFoto {
  id: number;
  nombre: string;
  mime: string;
  tamano: number;
  subidoEn: string;
}

export interface ActivoDetalle extends ActivoFijo {
  asignaciones: ActivoAsignacion[];
  salidas: ActivoSalida[];
}

export interface ActivoPagina<T> {
  items: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

export interface ActivoFiltros {
  tipoFecha?: 'alta' | 'transferencia' | 'baja';
  desde?: string;
  hasta?: string;
  fotos?: 'con' | 'sin' | '';
  asignables?: boolean;
  q?: string;
  estado?: string;
  calidad?: string;
  categoriaId?: number | null;
  zonaId?: number | null;
  areaId?: number | null;
  custodioId?: number | null;
  sinCustodio?: boolean;
  pagina?: number;
  porPagina?: number;
}

export interface ActivoCatalogo {
  categorias: ActivoCatalogoItem[];
  zonas: ActivoCatalogoItem[];
  areas: ActivoCatalogoItem[];
  custodios: ActivoCustodio[];
  estados: EstadoActivo[];
  calidades: CalidadActivo[];
  tiposAsignacion: TipoAsignacion[];
  motivosSalida: MotivoSalida[];
  /** Custodio de Activos Fijos que recibe las devoluciones. */
  encargadoDevolucionId: number | null;
}

export interface ActivoResumen {
  recientes?: Pick<ActivoFijo, 'id' | 'codigo' | 'nombre' | 'fechaAlta'>[];
  custodiosActivos?: number;
  categorias?: number;
  usuarios?: number;
  total: number;
  vigentes: number;
  porEstado: Record<string, number>;
  porCalidad: Record<string, number>;
  porCategoria: { categoriaId: number | null; nombre: string; cantidad: number }[];
  porZona: { zonaId: number | null; nombre: string; cantidad: number }[];
  salidasAbiertas: number;
  salidasVencidas: number;
  sinCustodio: number;
}

export interface ActivoReporteArea {
  areaId: number | null;
  nombre: string;
  cantidad: number;
}

export interface ActivoNuevo {
  codigo: string;
  nombre: string;
  marca?: string | null;
  modelo?: string | null;
  serie?: string | null;
  calidad: CalidadActivo;
  descripcion?: string | null;
  categoriaId: number | null;
  zonaId: number | null;
  custodioId?: number | null;
}

/** Devolución a Activos Fijos hecha por el sistema al reasignar (o al devolver) un activo. */
export interface DevolucionActivo {
  activoId: number;
  codigo: string;
  de: ActivoCustodio | null;
  a: ActivoCustodio | null;
}

export interface ResultadoAsignacionMultiple {
  asignados: number;
  omitidos: { id: number; codigo: string | null; motivo: string }[];
  devoluciones: DevolucionActivo[];
  advertencia: string | null;
}

/** Respuesta de asignar o devolver un activo: el activo y, si hubo, la devolución a Activos Fijos. */
export type ActivoConDevolucion = ActivoFijo & { devolucion: DevolucionActivo | null; advertencia?: string | null };

/** Etiquetas y tonos para mostrar cada estado con `app-status-chip`. */
export const ESTADO_ACTIVO_UI: Record<EstadoActivo, { texto: string; tono: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  NUEVA_ADQUISICION: { texto: 'Nueva adquisición', tono: 'info' },
  ASIGNACION: { texto: 'Asignado', tono: 'success' },
  TRANSFERENCIA: { texto: 'Transferido', tono: 'success' },
  MANTENIMIENTO: { texto: 'Mantenimiento', tono: 'warning' },
  DEVUELTO: { texto: 'Devuelto a Activos Fijos', tono: 'info' },
  EN_SALIDA: { texto: 'En salida', tono: 'warning' },
  BAJA: { texto: 'De baja', tono: 'danger' }
};

export const CALIDAD_ACTIVO_UI: Record<CalidadActivo, { texto: string; tono: 'success' | 'warning' | 'danger' }> = {
  BUENO: { texto: 'Bueno', tono: 'success' },
  REGULAR: { texto: 'Regular', tono: 'warning' },
  MALO: { texto: 'Malo', tono: 'danger' }
};

export const MOTIVO_SALIDA_UI: Record<MotivoSalida, string> = {
  MANTENIMIENTO: 'Mantenimiento',
  REPARACION_EXTERNA: 'Reparación externa',
  PRESTAMO_EVENTO: 'Préstamo para evento',
  CALIBRACION: 'Calibración',
  OTRO: 'Otro'
};
