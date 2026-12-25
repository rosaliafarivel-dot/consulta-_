import { Component } from '@angular/core';
import { PaginaAlp } from '../pagina-alp';

@Component({ standalone: false, selector: 'app-alp-auditoria', templateUrl: './auditoria.page.html' })
export class AuditoriaPage extends PaginaAlp {
  registros: { id: number; fecha: string; usuario: string; accion: string; detalle: string }[] = [];
  usuarios: string[] = [];
  usuario = '';

  protected async traer() {
    const r = await this.api.get<{ registros: AuditoriaPage['registros']; usuarios: AuditoriaPage['usuarios'] }>('auditoria', { usuario: this.usuario });
    return () => { this.registros = r.registros; this.usuarios = r.usuarios; };
  }
}
