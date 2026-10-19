export interface Modulo {
  mdl_id: number;
  mdl_nombre: string;
  mdl_descripcion: string;
  mdl_icono: string;
  mdl_ruta: string;
  mdl_orden: number;
  mdl_color: string;
  /** Categoría para agrupar el menú principal: EMR, LIS, RIS / PACS, Farmacia, Administración. */
  mdl_grupo?: string;
  mdl_roles: number[];
  mdl_activo: boolean;
}

export interface ItemMenu {
  mns_id: number;
  mns_modulo_id: number;
  mns_nombre: string;
  mns_icono: string;
  mns_ruta: string;
  mns_padre_id: number | null;
  mns_orden: number;
  mns_activo: boolean;
  mns_grupo?: string;
}
