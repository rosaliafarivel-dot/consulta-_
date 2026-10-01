import { Establecimiento } from './medico.model';

export interface Usuario {
  srs_id: number;
  srs_nombre: string;
  srs_apellido: string;
  srs_email: string;
  srs_usuario: string;
  srs_contrasena: string;
  srs_rol_id: number;
  srs_establecimiento_id: number | null;
  srs_estado: 'activo' | 'inactivo';
  srs_creado_en: string;
}

export interface SesionUsuario {
  usuario: Usuario;
  rol: Rol;
  token: string;
  establecimientoSeleccionado?: Establecimiento;
}

export interface Rol {
  rls_id: number;
  rls_nombre: string;
  rls_codigo: string;
  rls_descripcion: string;
  rls_estado: string;
}
