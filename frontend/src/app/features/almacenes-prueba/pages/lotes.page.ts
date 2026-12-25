import { Component } from '@angular/core';

import { PaginaAlp } from '../pagina-alp';

interface Lote { id: number; lote: string; fecha_vencimiento: string; cantidad: number; dias_restantes: number; estado: 'vencido' | 'por_vencer' | 'vigente'; codigo: string; nombre: string; unidad: string; }
interface Entrega { fecha: string; usuario: string; destino: string; lote: string; fecha_vencimiento: string; cantidad: number; codigo: string; nombre: string; unidad: string; }

@Component({ standalone: false, selector: 'app-alp-lotes', templateUrl: './lotes.page.html' })
export class LotesPage extends PaginaAlp {
  vista: 'lotes' | 'entregas' = 'lotes';
  lotes: Lote[] = [];
  entregas: Entrega[] = [];
  usuarios: { id: number; nombre: string }[] = [];
  desde = '';
  hasta = '';
  usuario = '';

  protected async traer() {
    const fechas = { desde: this.desde, hasta: this.hasta };
    if (this.vista === 'lotes') {
      const lotes = await this.api.get<Lote[]>('lotes', fechas);
      return () => { this.lotes = lotes; };
    }
    const r = await this.api.get<{ entregas: Entrega[]; usuarios: { id: number; nombre: string }[] }>('entregas', { ...fechas, usuario: this.usuario });
    return () => { this.entregas = r.entregas; this.usuarios = r.usuarios; };
  }

  ver(vista: 'lotes' | 'entregas'): void { this.vista = vista; this.desde = this.hasta = this.usuario = ''; this.cargar(); }

  tono(l: Lote): 'danger' | 'warning' | 'success' { return l.estado === 'vencido' ? 'danger' : l.estado === 'por_vencer' ? 'warning' : 'success'; }
  texto(l: Lote): string {
    if (l.estado === 'vencido') return `Vencido hace ${-l.dias_restantes} días`;
    return l.dias_restantes === 0 ? 'Vence hoy' : l.estado === 'por_vencer' ? `Vence en ${l.dias_restantes} días` : 'Vigente';
  }
}
