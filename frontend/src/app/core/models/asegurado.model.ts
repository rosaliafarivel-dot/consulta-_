export interface Asegurado {
  sgr_id: number;
  sgr_ci: string;
  sgr_ci_complemento?: string | null;
  sgr_ci_expedicion: string;
  sgr_nombre: string;
  sgr_apellido_paterno: string;
  sgr_apellido_materno: string;
  sgr_fecha_nacimiento: string;
  sgr_genero: 'M' | 'F';
  sgr_telefono: string;
  sgr_direccion: string;
  sgr_empresa_id: number;
  sgr_num_patronal: string;
  sgr_fecha_afiliacion: string;
  sgr_estado: 'activo' | 'suspendido' | 'baja';
  sgr_tipo_asegurado: 'titular' | 'beneficiario';
  sgr_grupo_sanguineo?: string;
}

export interface Beneficiario {
  bnf_id: number;
  bnf_asegurado_id: number;
  bnf_ci: string;
  bnf_ci_complemento?: string | null;
  bnf_ci_expedicion: string;
  bnf_nombre: string;
  bnf_apellido_paterno: string;
  bnf_apellido_materno: string;
  bnf_fecha_nacimiento: string;
  bnf_genero: 'M' | 'F';
  bnf_relacion_familiar: 'conyuge' | 'hijo' | 'dependiente';
  bnf_fecha_afiliacion: string;
  bnf_estado: 'activo' | 'inactivo';
}

export interface Empresa {
  mpr_id: number;
  mpr_razon_social: string;
  mpr_nit: string;
  mpr_direccion: string;
  mpr_telefono: string;
  mpr_sector: string;
  mpr_fecha_afiliacion: string;
  mpr_estado: string;
}
