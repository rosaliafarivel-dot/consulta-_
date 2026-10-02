import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafArticulo, CafMovimiento, CafTipoAjuste } from '../../../core/models/cafeteria.model';

/** Existencias, ajustes de stock con kardex y alertas de stock bajo. */
@Component({
  standalone: false,
  selector: 'app-inventario-caf',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioCafPage implements OnInit {
  cargando = true;
  articulos: CafArticulo[] = [];
  busqueda = '';
  soloBajos = false;

  // Ajuste
  seleccionado: CafArticulo | null = null;
  tipo: CafTipoAjuste = 'entrada';
  cantidad: number | null = null;
  motivo = '';
  guardando = false;

  // Kardex
  movimientos: CafMovimiento[] = [];
  verKardexDe: CafArticulo | null = null;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.cafService.listarArticulos(true).subscribe({
      next: a => { this.articulos = a; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el inventario'); }
    });
  }

  estaBajo(a: CafArticulo): boolean { return a.art_stock <= a.art_stock_minimo; }

  get filas(): CafArticulo[] {
    const q = this.busqueda.trim().toLowerCase();
    return this.articulos.filter(a =>
      (!q || a.art_nombre.toLowerCase().includes(q)) && (!this.soloBajos || (a.art_activo && this.estaBajo(a))));
  }

  get totalBajos(): number { return this.articulos.filter(a => a.art_activo && this.estaBajo(a)).length; }

  tonoStock(a: CafArticulo): 'danger' | 'warning' | 'success' {
    return a.art_stock === 0 ? 'danger' : this.estaBajo(a) ? 'warning' : 'success';
  }

  // ── Ajuste ──
  abrirAjuste(a: CafArticulo): void {
    this.seleccionado = a; this.tipo = 'entrada'; this.cantidad = null; this.motivo = ''; this.verKardexDe = null;
  }

  get etiquetaCantidad(): string {
    return this.tipo === 'ajuste' ? 'Nuevo stock contado *' : 'Cantidad *';
  }

  guardarAjuste(): void {
    if (!this.seleccionado) { return; }
    const n = Number(this.cantidad);
    const minimo = this.tipo === 'ajuste' ? 0 : 1;
    if (this.cantidad === null || !Number.isInteger(n) || n < minimo) {
      this.toast.advertencia(this.tipo === 'ajuste' ? 'Ingresa el stock contado (0 o más)' : 'La cantidad debe ser un entero mayor que 0'); return;
    }
    if (this.tipo === 'salida' && n > this.seleccionado.art_stock) {
      this.toast.advertencia(`Solo hay ${this.seleccionado.art_stock} en stock`); return;
    }
    this.guardando = true;
    this.cafService.ajustarStock(this.seleccionado.art_id, { tipo: this.tipo, cantidad: n, motivo: this.motivo.trim() || undefined }).subscribe({
      next: a => {
        this.guardando = false; this.toast.exito(`Stock de ${a.art_nombre}: ${a.art_stock}`);
        this.seleccionado = null; this.recargar();
      },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo ajustar el stock'); }
    });
  }

  // ── Kardex ──
  abrirKardex(a: CafArticulo): void {
    this.verKardexDe = a; this.seleccionado = null; this.movimientos = [];
    this.cafService.listarMovimientos(a.art_id).subscribe({
      next: m => this.movimientos = m,
      error: () => this.toast.error('No se pudo cargar el kardex')
    });
  }

  etiquetaMovimiento(t: string): string {
    return ({ entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste', venta: 'Venta', devolucion: 'Devolución' } as Record<string, string>)[t] ?? t;
  }

  tonoMovimiento(t: string): 'success' | 'danger' | 'info' | 'warning' | 'neutral' {
    return t === 'entrada' || t === 'devolucion' ? 'success' : t === 'salida' || t === 'venta' ? 'danger' : t === 'ajuste' ? 'info' : 'neutral';
  }
}
