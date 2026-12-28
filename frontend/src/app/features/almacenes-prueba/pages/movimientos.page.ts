import { Component } from '@angular/core';
import { MovimientoAlp, ProductoAlp } from '../almacenes-prueba.service';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { PaginaAlp } from '../pagina-alp';

@Component({ standalone: false, selector: 'app-alp-movimientos', templateUrl: './movimientos.page.html' })
export class MovimientosPage extends PaginaAlp {
  movimientos: MovimientoAlp[] = [];
  productos: ProductoAlp[] = [];
  opciones: OpcionBuscable[] = [];
  q = '';
  f = this.vacio();

  get elegido(): ProductoAlp | undefined { return this.productos.find(p => p.id === this.f.producto_id); }

  protected async traer() {
    const [movimientos, r] = await Promise.all([
      this.api.get<MovimientoAlp[]>('movimientos', { q: this.q.trim() }), this.api.get<{ productos: ProductoAlp[] }>('productos'),
    ]);
    return () => {
      this.movimientos = movimientos;
      this.productos = r.productos;
      this.opciones = r.productos.map(p => ({ valor: p.id, etiqueta: p.nombre, detalle: `${p.codigo} · quedan ${p.existencia} ${p.unidad}` }));
    };
  }

  async registrar(): Promise<void> {
    if (!this.f.producto_id) { this.toast.advertencia('Elige un producto de la lista.'); return; }
    const { tipo, fecha } = this.f;
    if (await this.guardar(() => this.api.post('movimientos', this.f), tipo === 'entrada' ? 'Entrada registrada.' : 'Salida registrada.')) this.f = { ...this.vacio(), tipo, fecha };
  }

  private vacio() {
    return {
      tipo: 'entrada', producto_id: null as number | null, cantidad: null as number | null, fecha: this.ctx.hoy, codigo_lote: '', fecha_vencimiento: '',
      referencia: '', proveedor: '', destino: '', observacion: '',
    };
  }
}
