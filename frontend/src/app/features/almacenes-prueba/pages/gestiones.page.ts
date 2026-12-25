import { Component } from '@angular/core';

import { PaginaAlp } from '../pagina-alp';

interface Gestion { anio: number; abierta: boolean; ultima: boolean; cerrada_en: string | null; cerrada_por: string | null; productos: number; unidades: number; valor: number; }

@Component({ standalone: false, selector: 'app-alp-gestiones', templateUrl: './gestiones.page.html' })
export class GestionesPage extends PaginaAlp {
  gestiones: Gestion[] = [];
  anio = Number(this.ctx.hoy.slice(0, 4));

  protected async traer() {
    const gestiones = await this.api.get<Gestion[]>('gestiones');
    return () => { this.gestiones = gestiones; };
  }

  iniciar(): Promise<boolean> { return this.guardar(() => this.api.post('gestiones', { anio: this.anio }), `Gestión ${this.anio} iniciada.`); }

  async cerrar(g: Gestion): Promise<void> {
    const si = await this.confirmar.confirmar({
      titulo: `Cerrar la gestión ${g.anio}`, mensaje: 'El cierre es definitivo: ya no se podrán registrar movimientos ni cambios en ese año.', textoConfirmar: 'Cerrar definitivamente', peligroso: true,
    });
    if (si) await this.guardar(() => this.api.post(`gestiones/${g.anio}/cerrar`), `Gestión ${g.anio} cerrada.`);
  }

  async abrir(g: Gestion): Promise<void> {
    const si = await this.confirmar.confirmar({ titulo: `Abrir la gestión ${g.anio + 1}`, mensaje: `El saldo final de ${g.anio} pasará a ser el saldo inicial de ${g.anio + 1}.`, textoConfirmar: 'Abrir' });
    if (si && await this.guardar(() => this.api.post('gestiones/siguiente'), `Gestión ${g.anio + 1} abierta.`)) await this.api.elegirGestion(g.anio + 1);
  }
}
