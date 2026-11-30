export type ImporteMatriz = string | null;
export interface FiltrosMatriz {
  gestion: number; q?: string; sector?: string; mes?: number; estado?: string;
  vista?: string; pagina?: number; tamano?: number; orden?: string;
}
export interface EmpresaMatriz {
  id: number; nombre: string; nit: string; patronal: string | null; sector: string; tipo: string;
  cobrado: ImporteMatriz; liquidado: ImporteMatriz; saldo: ImporteMatriz; recibos: number;
  mesesAlDia: number; mesesSinImporte: number; mesesSinPago: number; diferencias: number;
  estado: string; notificaciones: number;
  congelamientoJuridico?: boolean;
}
export interface ConsultaMatriz {
  registros: EmpresaMatriz[]; total: number; pagina: number; paginas: number; tamano: number;
  resumen: { cobrado: string; liquidado: string; saldo: string; mesesSinImporte: number; diferencias: number };
  sectores: string[]; estados: Record<string, string>; filtros: FiltrosMatriz; consultadoEn: string;
}
export interface ReciboMatriz {
  id: string; declaracionId: string; codigo: string | null; estado: string; cobrado: ImporteMatriz;
  campos: Record<string, string | number | null>;
}
export interface MesMatriz {
  mes: number; periodo: string; nombre: string; estado: string; estadoOficial: string | null;
  cobrado: ImporteMatriz; liquidado: ImporteMatriz; saldo: ImporteMatriz; deudaMatriz: ImporteMatriz; saldoRecibos: ImporteMatriz;
  vencimiento: string; vencimientoFuente?: string; fechaPago: string | null; turnoPresentacion: null; observaciones: string | null;
  campos: Record<string, string | number | null>; recibos: ReciboMatriz[];
}
export interface NotaMatriz {
  id: string; tipo: string; numero: string; emision: string; vencimiento: string | null;
  monto: ImporteMatriz; estado: string; periodos: string | null; observaciones: string | null;
  entrega: null; receptor: null; firma: null;
}
export interface DetalleMatriz {
  empresaId: number; gestion: number; ficha: Record<string, string | null>; meses: MesMatriz[];
  camposMes: { clave: string; etiqueta: string; tipo: string }[];
  devengados: Record<string, null>; retroactivo: Record<string, null>;
  totalGeneral: ImporteMatriz; cobrado: ImporteMatriz; saldo: ImporteMatriz;
  notificaciones: NotaMatriz[];
  congelamientos?: { fecha: string; monto: ImporteMatriz; periodos: string[] }[];
  hojasAuxiliares?: { nombre: string; vista: string; campos: { letra: string; etiqueta: string; tipo?: string; valor: string | null }[] }[];
  camposReferencia: { letra: string; grupo: string; etiqueta: string; tipo?: string; valor: string | number | null }[];
}
