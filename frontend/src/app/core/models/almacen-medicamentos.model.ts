export interface AlmMedPartida {
  id: number;
  codigo: string;
  nombre: string;
  estado: string;
}

export interface AlmMedProducto {
  id: number;
  codigo: string;
  partidaId?: number | null;
  nombre: string;
  tipoProducto: string;
  grupoProducto?: string | null;
  concentracion?: string | null;
  formaFarmaceutica?: string | null;
  unidadPresentacion?: string | null;
  stockMinimo: number;
  estado: string;
  partida?: { id?: number; codigo: string; nombre: string } | null;
}

export interface AlmMedLoteItem {
  id: number;
  codigoLote: string;
  fechaIngreso?: string | null;
  fechaVencimiento?: string | null;
  cantidadInicial?: number;
  cantidadActual: number;
  precioUnitario: number;
  valorActual?: number;
  proveedor?: string | null;
}

export interface AlmMedInventarioItem {
  id: number;
  codigo: string;
  nombre: string;
  concentracion?: string | null;
  formaFarmaceutica?: string | null;
  unidadPresentacion?: string | null;
  grupoProducto?: string | null;
  stockMinimo: number;
  stockTotal: number;
  proximoVencimiento?: string | null;
  estadoStock: 'NORMAL' | 'STOCK_BAJO' | 'SIN_STOCK';
  estadoVencimiento: 'VIGENTE' | 'PROXIMO' | 'VENCIDO' | 'SIN_VENCIMIENTO';
  partida?: { codigo: string; nombre: string } | null;
  lotes: AlmMedLoteItem[];
}

export interface AlmMedProveedor {
  id: number;
  nombre: string;
  nit?: string | null;
  telefono?: string | null;
  estado: string;
}

export interface AlmMedUnidadDestino {
  id: number;
  nombre: string;
  sigla?: string | null;
  tipo: string;
  estado: string;
}

export interface AlmMedSolicitante {
  id: number;
  nombre: string;
  cargo?: string | null;
  estado: string;
}

export interface AlmMedMovimientoKardex {
  id: string;
  tipo: 'INGRESO' | 'SALIDA' | 'REEMBOLSO_INGRESO' | 'EGRESO_REEMBOLSO';
  esReembolso: boolean;
  fecha: string | null;
  usuario?: string | null;
  referencia: string;
  documento?: string | null;
  partida?: string | null;
  codigo?: string | null;
  producto?: string | null;
  forma?: string | null;
  procedencia?: string | null;
  lote?: string | null;
  vencimiento?: string | null;
  cantidad: number;
  precioUnitario: number;
  total: number;
}

export interface AlmMedReporteIngreso {
  id: number;
  numeroNota: string;
  numeroRemision?: string | null;
  fecha: string;
  proveedor: string;
  tipoIngreso: string;
  periodoCerrado: boolean;
  puedeEditar: boolean;
  editado: boolean;
}

export interface AlmMedReporteSalida {
  id: number;
  numeroSalida: number;
  numeroPedido?: string | null;
  fecha: string;
  destino: string;
  tipoSalida: string;
  periodoCerrado: boolean;
  puedeEditar: boolean;
  editado: boolean;
}

export interface AlmMedTablaAFila {
  numero: number;
  grupo: string;
  saldoAnterior: number;
  transferencias: number;
  comprasLocales: number;
  totalIngresos: number;
  egresos: number;
  saldoMes: number;
}

export interface AlmMedTablaBFila {
  numero: number;
  grupo: string;
  itemsConStock: number;
  cantidades: { saldoInicial: number; entradas: number; salidas: number; saldoFinal: number };
  valores: { saldoInicial: number; entradas: number; salidas: number; saldoFinal: number };
}

export interface AlmMedResumenMensual {
  meta: {
    advertencia?: string;
    periodo: string;
    mesNombre: string;
    anio: number;
    almacen: string;
    estado: 'PRELIMINAR' | 'CERRADO';
    cierreId: number | null;
    cerradoEn: string | null;
    usuarioCierre: string | null;
    totalItemsCatalogo: number;
  };
  tablaA: AlmMedTablaAFila[];
  totalesA: Omit<AlmMedTablaAFila, 'numero' | 'grupo'>;
  tablaB: AlmMedTablaBFila[];
  totalesB: {
    cantidades: { saldoInicial: number; entradas: number; salidas: number; saldoFinal: number };
    valores: { saldoInicial: number; entradas: number; salidas: number; saldoFinal: number };
  };
}

export interface AlmMedCierreHistorial {
  advertencia?: string;
  id: number;
  periodo: string;
  fechaDesde: string;
  fechaHasta: string;
  almacen: string;
  estado: string;
  totalItems: number;
  importeSaldoMes: number;
  cerradoEn?: string | null;
  usuario?: string | null;
}
