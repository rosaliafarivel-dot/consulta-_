export interface Medico {
  mdc_id: number;
  mdc_ci: string;
  mdc_nombre: string;
  mdc_apellido_paterno: string;
  mdc_apellido_materno: string;
  mdc_registro_profesional: string;
  mdc_especialidad_id: number;
  mdc_establecimiento_id: number;
  mdc_sede_id?: number;
  mdc_telefono: string;
  mdc_email: string;
  mdc_usuario_id: number;
  mdc_estado: 'activo' | 'inactivo';
  /** Costo estimado por hora de contrato (Bs.), usado para calcular el impacto económico de inasistencias. */
  mdc_costo_hora?: number;
}

export interface Enfermera {
  enf_id: number;
  enf_ci: string;
  enf_nombre: string;
  enf_apellido_paterno: string;
  enf_apellido_materno: string;
  enf_registro_profesional: string;
  enf_area: string;
  enf_establecimiento_id: number;
  enf_telefono: string;
  enf_email: string;
  enf_usuario_id: number;
  enf_estado: 'activo' | 'inactivo';
}

export interface Especialidad {
  spc_id: number;
  spc_nombre: string;
  /** Código de negocio estable (ver core/constants/especialidades.constants.ts). */
  spc_codigo?: string | null;
  spc_descripcion: string;
  spc_duracion_consulta: number;
  spc_fichas_virtuales: number;
  spc_fichas_presenciales: number;
  spc_activa: boolean;
}

export interface Consultorio {
  cns_id: number;
  cns_nombre: string;
  cns_establecimiento_id: number;
  cns_sede_id?: number;
  cns_especialidad_id: number;
  cns_piso: number;
  cns_numero: string;
  cns_activo: boolean;
}

export interface Establecimiento {
  stb_id: number;
  stb_nombre: string;
  stb_tipo: string;
  stb_departamento: string;
  stb_ciudad: string;
  stb_direccion: string;
  stb_telefono: string;
  stb_nivel: string;
  stb_ente_gestor: string;
  stb_estado: string;
  /** Usuario administrador del Ente Gestor responsable de este establecimiento. */
  stb_admin_usuario_id?: number | null;
}
