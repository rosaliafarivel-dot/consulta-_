import { Component } from '@angular/core';
import { FilaExamen } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { enlaceTramite } from '../tramites';

interface Inicio { resumen: { hoy: number; libres_hoy: number; proximas: number; registrados_mes: number; en_consulta: number; atendidos: number }; citas: FilaExamen[]; }

@Component({ standalone: false, selector: 'app-mdt-inicio', templateUrl: './inicio.page.html' })
export class InicioPage extends PaginaMdt {
  readonly enlace = enlaceTramite;
  datos: Inicio | null = null;
  protected async traer() { const r = await this.api.get<Inicio>('inicio'); return () => { this.datos = r; }; }
}
