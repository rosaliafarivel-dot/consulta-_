import { Component } from '@angular/core';
import { ProductoAlp } from '../almacenes-prueba.service';
import { PaginaAlp } from '../pagina-alp';

@Component({ standalone: false, selector: 'app-alp-productos', templateUrl: './productos.page.html' })
export class ProductosPage extends PaginaAlp {
  productos: ProductoAlp[] = [];
  partidas: string[] = [];
  q = '';
  partida = '';
  editando: { id: number | null; codigo: string; nombre: string; unidad: string; partida: string; precio: number | string } | null = null;
  minimo: { producto: ProductoAlp; valor: string | number | null } | null = null;

  protected async traer() {
    const r = await this.api.get<{ productos: ProductoAlp[]; partidas: string[] }>('productos', { q: this.q.trim(), partida: this.partida });
    return () => { this.productos = r.productos; this.partidas = r.partidas; };
  }

  nuevo(): void { this.minimo = null; this.editando = { id: null, codigo: '', nombre: '', unidad: '', partida: this.partida, precio: 0 }; }
  editar(p: ProductoAlp): void { this.minimo = null; this.editando = { id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, partida: p.partida, precio: p.precio }; }
  editarMinimo(p: ProductoAlp): void { this.editando = null; this.minimo = { producto: p, valor: p.stock_minimo }; }

  async guardarProducto(): Promise<void> {
    const p = this.editando;
    if (!p) return;
    const hecho = await this.guardar(() => (p.id ? this.api.put(`productos/${p.id}`, p) : this.api.post('productos', p)), p.id ? 'Producto actualizado.' : 'Producto registrado con existencia 0. Ahora registra su entrada con lote.');
    if (hecho) this.editando = null;
  }

  async guardarMinimo(): Promise<void> {
    const m = this.minimo;
    if (m && await this.guardar(() => this.api.put(`productos/${m.producto.id}/stock-minimo`, { stock_minimo: m.valor }), 'Mínimo de reposición guardado.')) this.minimo = null;
  }

  async eliminar(p: ProductoAlp): Promise<void> {
    const si = await this.confirmar.confirmar({ titulo: 'Eliminar producto', mensaje: `Se eliminará ${p.codigo} · ${p.nombre}. No se puede deshacer.`, textoConfirmar: 'Eliminar', peligroso: true });
    if (si) await this.guardar(() => this.api.borrar(`productos/${p.id}`), 'Producto eliminado.');
  }
}
