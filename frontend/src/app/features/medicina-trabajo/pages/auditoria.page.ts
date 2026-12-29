import { Component } from '@angular/core';
import { PaginaMdt } from '../pagina-mdt';

@Component({ standalone: false, selector: 'app-mdt-auditoria', templateUrl: './auditoria.page.html' })
export class AuditoriaPage extends PaginaMdt {
  registros: { id: number; fecha: string; usuario: string; detalle: string }[] = [];
  usuarios: string[] = [];
  usuario = '';
  protected async traer() {
    const r = await this.api.get<{ registros: AuditoriaPage['registros']; usuarios: string[] }>('auditoria', { usuario: this.usuario });
    return () => { this.registros = r.registros; this.usuarios = r.usuarios; };
  }
}
