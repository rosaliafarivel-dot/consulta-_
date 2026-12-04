export type ContextoEmpresaPortal = 'PUBLICO' | 'PRIVADO';

export interface ProcesoCoactivoPortal {
  activo: boolean;
  fechaInicioIso?: string | null;
  fechaInicio?: string | null;
  periodos?: string[];
  periodosTexto?: string;
  numeroInforme?: string | null;
}

export interface EmpresaPortal {
  emp_id?: number;
  id: number;
  razonSocial: string;
  nit: string;
  numeroPatronal: string;
  tipoEmpleador?: string;
  contextoEmpresa?: ContextoEmpresaPortal | null;
  direccion?: string;
  telefono?: string;
  sector?: string;
  email?: string;
  representanteLegal?: string;
  ciRepresentante?: string;
  debeCambiarPassword?: boolean;
  congelada?: boolean;
  congelamiento?: {
    id?: number;
    fechaCongelamiento?: string | null;
    motivo?: string | null;
    referencia?: string | null;
    numeroInforme?: string | null;
  } | null;
  procesoCoactivo?: ProcesoCoactivoPortal | null;
}
