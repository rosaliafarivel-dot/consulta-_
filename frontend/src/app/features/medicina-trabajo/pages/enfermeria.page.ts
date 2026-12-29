import { Component } from '@angular/core';
import { PaginaMdt } from '../pagina-mdt';

@Component({ standalone: false, selector: 'app-mdt-enfermeria', templateUrl: './enfermeria.page.html' })
export class EnfermeriaPage extends PaginaMdt {
  filas: { id: number; nombre: string; categoria: string; area: string; matricula: string | null }[] = [];
  protected async traer() { const r = await this.api.get<EnfermeriaPage['filas']>('enfermeria'); return () => { this.filas = r; }; }
}
