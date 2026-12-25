import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MovimientoAlp, ProductoAlp } from '../almacenes-prueba.service';
import { PaginaAlp } from '../pagina-alp';

interface Saldos { inicial: number; inicial_bs: number; final: number; final_bs: number; }
interface General { filas: (Saldos & { partida: string; descripcion: string })[]; totales: Saldos; }
interface Kardex { producto: ProductoAlp | null; coincidencias: ProductoAlp[]; movimientos: MovimientoAlp[]; totales?: { entradas: number; salidas: number }; }

@Component({ standalone: false, selector: 'app-alp-kardex', templateUrl: './kardex.page.html' })
export class KardexPage extends PaginaAlp {
  q = '';
  general: General | null = null;
  kardex: Kardex | null = null;
  private producto: number | null = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('producto')) || null;

  protected async traer() {
    if (this.producto || this.q.trim()) {
      const kardex = await this.api.get<Kardex>('kardex', { producto: this.producto, q: this.q.trim() });
      return () => { this.kardex = kardex; this.general = null; };
    }
    const general = await this.api.get<General>('kardex/general');
    return () => { this.general = general; this.kardex = null; };
  }

  buscar(): void { this.producto = null; this.cargar(); }
  abrir(id: number): void { this.producto = id; this.cargar(); }
  verGeneral(): void { this.q = ''; this.buscar(); }
  verPartida(partida: string): void { this.q = partida; this.buscar(); }
}
