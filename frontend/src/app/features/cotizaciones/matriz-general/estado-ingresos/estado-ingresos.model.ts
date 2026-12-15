export type ValorIngreso = string | number | null;
export interface ColumnaIngreso {
  clave: string; etiqueta: string; grupo: string;
  tipo: 'texto' | 'fecha' | 'numero' | 'dinero'; azul: boolean; inicial: boolean;
}
export interface DeclaracionComponenteIngreso {
  id: string;
  declaracionId: string;
  codigo: string | null;
  periodo: string;
  importe: string | null;
  cobrado: string | null;
  saldo: string | null;
  estado: string;
  campos: Record<string, ValorIngreso>;
}
export interface RegistroIngreso {
  id: string; declaracionId: string; empresaId: number; codigo: string | null;
  cobrado: string | null; saldo: string | null; estado: string;
  complementaria: string | null; banco: string | null; funcionario: string | null;
  campos: Record<string, ValorIngreso>;
  esConsolidado?: boolean;
  cantidadDeclaraciones?: number;
  periodos?: string[];
  declaraciones?: DeclaracionComponenteIngreso[];
}
export interface FiltrosIngresos {
  q?: string; rubro?: string; desde?: string; hasta?: string; fecha?: string;
  periodo?: string; pagina?: number; tamano?: number; orden?: string; formato?: string;
}
export interface ConsultaIngresos {
  registros: RegistroIngreso[]; columnas: ColumnaIngreso[];
  pagina: number; paginas: number; tamano: number; total: number;
  resumen: { cobrado: string; liquidado: string; saldo: string };
  rubros: string[]; filtros: FiltrosIngresos; consultadoEn: string;
}
