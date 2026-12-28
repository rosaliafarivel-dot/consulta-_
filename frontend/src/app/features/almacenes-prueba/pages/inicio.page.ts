import { Component } from '@angular/core';
import { MovimientoAlp, ProductoAlp } from '../almacenes-prueba.service';
import { PaginaAlp } from '../pagina-alp';

interface Inicio {
  resumen: { productos: number; unidades: number; valor: number; bajos: number };
  bajos: ProductoAlp[];
  por_vencer: { lote: string; fecha_vencimiento: string; cantidad: number; vencido: boolean; codigo: string; nombre: string; unidad: string }[];
  recientes: MovimientoAlp[];
  familias: { familia: string; cantidad: number }[];
}

@Component({ standalone: false, selector: 'app-alp-inicio', templateUrl: './inicio.page.html' })
export class InicioPage extends PaginaAlp {
  datos: Inicio | null = null;

  protected async traer() {
    if (!this.ctx.gestion) return () => { this.datos = null; };
    const datos = await this.api.get<Inicio>('inicio');
    return () => { this.datos = datos; };
  }
}
