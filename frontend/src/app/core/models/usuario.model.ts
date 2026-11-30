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
  /** Datos de perfil: los edita el propio usuario (el cargo lo asigna un administrador). */
  srs_telefono?: string | null;
  srs_cargo?: string | null;
  srs_biografia?: string | null;
  srs_rol_nombre?: string | null;
  srs_rol_codigo?: string | null;
  /** ¿Tiene foto de perfil? Si no, se muestran las iniciales. */
  srs_tiene_foto?: boolean;
  /** Cambia con cada foto nueva; sirve para no mostrar una foto vieja desde la caché. */
  srs_foto_version?: number | null;
  /** Zonas de activos fijos asignadas (vacío = sin restricción por zona). */
  srs_zonas_ids?: number[];
  /** Cantidad de módulos con excepción respecto de lo que da su rol. */
  srs_excepciones_modulos?: number;
}

/** Una zona de activos fijos que se puede asignar a un usuario. */
export interface ZonaAsignable {
  id: number;
  nombre: string;
}

/** Un módulo tal como lo ve un usuario concreto: lo que da su rol y su excepción, si la hay. */
export interface PermisoModuloUsuario {
  mdl_id: number;
  mdl_nombre: string;
  mdl_grupo: string | null;
  mdl_icono: string | null;
  del_rol: boolean;
  /** true = se le da aunque el rol no lo tenga; false = se le quita; null = vale lo del rol. */
  excepcion: boolean | null;
  efectivo: boolean;
}

export interface PermisosUsuario {
  rolId: number;
  rolNombre: string;
  modulos: PermisoModuloUsuario[];
}

export interface AccesosPropios {
  permitidos: number[];
  denegados: number[];
}

/** Lo que un usuario puede cambiar de sí mismo desde «Mi perfil». */
export interface DatosPerfilPropio {
  srs_nombre: string;
  srs_apellido: string;
  srs_email: string;
  srs_telefono: string | null;
  srs_biografia: string | null;
}

export interface FotoUsuarioEstado {
  srs_tiene_foto: boolean;
  srs_foto_version: number | null;
}

export interface SesionUsuario {
  alcanceDatos?: 'sede' | 'global_local';
  soloLectura?: boolean;
  usuario: Usuario;
  rol: Rol;
  token: string;
  establecimientoSeleccionado?: Establecimiento;
  establecimientoOperacion?: Establecimiento;
}

export interface Rol {
  rls_id: number;
  rls_nombre: string;
  rls_codigo: string;
  rls_descripcion: string;
  rls_estado: string;
}
