import { Component } from '@angular/core';
import { PaginaMdt } from '../pagina-mdt';

interface EmpresaFila { id: number; nombre: string; nit: string; patronal: string | null; telefono: string; estado: string; }

@Component({ standalone: false, selector: 'app-mdt-empresas', templateUrl: './empresas.page.html' })
export class EmpresasPage extends PaginaMdt {
  filas: EmpresaFila[] = [];
  total = 0;
  q = '';
  estado = 'alta';
  readonly estados: Record<string, string> = { alta: 'De alta', baja: 'De baja', baja_temporal: 'Baja temporal' };
  protected async traer() {
    const r = await this.api.get<{ total: number; filas: EmpresaFila[] }>('empresas', { q: this.q.trim(), estado: this.estado });
    return () => { this.filas = r.filas; this.total = r.total; };
  }
}
