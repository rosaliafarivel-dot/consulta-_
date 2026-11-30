export interface EmpresaKardex {
  id: number; numeroPatronal: string | null; nit: string; representanteLegal: string | null;
  nombre: string; direccion: string | null; telefono: string | null; gestion: number; zona: string | null; correo: string | null;
}
export interface OpcionEmpresaKardex { id: number; razonSocial: string; nit: string; accesoPortal?: { numeroPatronal: string } | null; }
export interface ColumnaKardex { clave: string; etiqueta: string; grupo: string; tipo: 'texto' | 'fecha' | 'dinero' | 'numero'; letra: string; }
export interface MovimientoKardex {
  id: string; declaracionId: string; codigo: string | null; periodo: string; cobrado: string | null; saldo: string | null; estado: string;
  campos: Record<string, string | number | null>;
}
export interface FiltrosKardex { empresaId: number; gestion: number; mes?: number; pagina?: number; tamano?: number; }
export interface ConsultaKardex {
  empresa: EmpresaKardex; columnas: ColumnaKardex[]; registros: MovimientoKardex[];
  total: number; pagina: number; paginas: number; tamano: number;
  resumen: { recibos: number; periodos: number; cobrado: string; liquidado: string; saldo: string };
  filtros: FiltrosKardex; consultadoEn: string;
}
