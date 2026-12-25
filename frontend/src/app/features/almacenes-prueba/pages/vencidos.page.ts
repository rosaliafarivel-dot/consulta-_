import { Component } from '@angular/core';
import { PaginaAlp } from '../pagina-alp';

interface Vencido {
  lote_id: number; lote: string; codigo: string; nombre: string; unidad: string; cantidad: number; fecha_vencimiento: string; dias_vencido: number;
  disposicion: { id: number; texto: string; estado: string; instruccion: string; creada_por: string; creada_en: string; informe: string | null; cantidad: number | null; ejecutada_por: string | null; ejecutada_en: string | null } | null;
}

@Component({ standalone: false, selector: 'app-alp-vencidos', templateUrl: './vencidos.page.html' })
export class VencidosPage extends PaginaAlp {
  vencidos: Vencido[] = [];
  abierto: Vencido | null = null;
  disposicion = '';
  observacion = '';

  protected async traer() {
    const vencidos = await this.api.get<Vencido[]>('vencidos');
    return () => { this.vencidos = vencidos; };
  }

  puede(v: Vencido): boolean { return v.disposicion ? v.disposicion.estado === 'pendiente_accion' && this.ctx.permisos.cumplir : this.ctx.permisos.disponer; }
  abrir(v: Vencido): void { this.abierto = v; this.disposicion = ''; this.observacion = ''; }

  async enviar(): Promise<void> {
    const v = this.abierto;
    if (!v) return;
    const cuerpo = { disposicion: this.disposicion, observacion: this.observacion };
    const hecho = v.disposicion
      ? await this.guardar(() => this.api.post(`disposiciones/${v.disposicion!.id}/cumplir`, cuerpo), 'Cumplimiento registrado.')
      : await this.guardar(() => this.api.post(`vencidos/${v.lote_id}/disposicion`, cuerpo), 'Disposición enviada a Almacenes.');
    if (hecho) this.abierto = null;
  }
}
