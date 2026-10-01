import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  CafArticulo, CafCaja, CafCategoria, CafCliente, CafItemCarrito, CafMetodoPago,
  CafPromocionAplicable, CafTipoEntrega
} from '../../../core/models/cafeteria.model';

@Component({
  standalone: false,
  selector: 'app-ventas-caf',
  templateUrl: './ventas.page.html',
  styleUrls: ['./ventas.page.scss']
})
export class VentasCafPage implements OnInit {
  cargando = true;
  turno: CafCaja | null = null;
  montoApertura: number | null = 0;

  categorias: CafCategoria[] = [];
  articulos: CafArticulo[] = [];
  categoriaSel: number | null = null;
  busqueda = '';

  carrito: CafItemCarrito[] = [];
  tipoEntrega: CafTipoEntrega = 'para_llevar';
  numeroMesa = '';
  metodoPago: CafMetodoPago = 'efectivo';

  busquedaCliente = '';
  clientesEncontrados: CafCliente[] = [];
  cliente: CafCliente | null = null;

  promociones: CafPromocionAplicable[] = [];
  promocionId: number | null = null;
  guardando = false;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void {
    this.cafService.turnoActivo().subscribe({
      next: t => { this.turno = t; this.cargarCatalogo(); },
      error: () => { this.cargando = false; this.toast.error('No se pudo consultar el turno de caja'); }
    });
  }

  private cargarCatalogo(): void {
    this.cafService.listarCategorias().subscribe(c => this.categorias = c.filter(x => x.ctg_activo));
    this.cafService.listarArticulos().subscribe({
      next: a => { this.articulos = a.filter(x => x.art_activo); this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el catálogo'); }
    });
  }

  abrirTurno(): void {
    this.cafService.abrirCaja(Number(this.montoApertura ?? 0)).subscribe({
      next: t => { this.turno = t; this.toast.exito('Turno de caja abierto'); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo abrir el turno')
    });
  }

  // ---- Catálogo ----
  get articulosFiltrados(): CafArticulo[] {
    const q = this.busqueda.trim().toLowerCase();
    return this.articulos.filter(a =>
      (this.categoriaSel === null || a.art_categoria_id === this.categoriaSel) &&
      (!q || a.art_nombre.toLowerCase().includes(q)));
  }

  // ---- Carrito (vive en el cliente; el servidor recalcula todo al vender) ----
  private enCarrito(a: CafArticulo): CafItemCarrito | undefined {
    return this.carrito.find(i => i.articulo.art_id === a.art_id);
  }

  agregar(a: CafArticulo): void {
    const item = this.enCarrito(a);
    const nueva = (item?.cantidad ?? 0) + 1;
    if (nueva > a.art_stock) { this.toast.advertencia(`No hay suficiente stock. Disponible: ${a.art_stock}`); return; }
    if (item) { item.cantidad = nueva; } else { this.carrito.push({ articulo: a, cantidad: 1 }); }
    this.recalcularPromos();
  }

  cambiarCantidad(item: CafItemCarrito, delta: number): void {
    const nueva = item.cantidad + delta;
    if (nueva < 1) { this.quitar(item); return; }
    if (nueva > item.articulo.art_stock) { this.toast.advertencia(`No hay suficiente stock. Disponible: ${item.articulo.art_stock}`); return; }
    item.cantidad = nueva;
    this.recalcularPromos();
  }

  quitar(item: CafItemCarrito): void {
    this.carrito = this.carrito.filter(i => i !== item);
    this.recalcularPromos();
  }

  vaciar(): void {
    this.carrito = [];
    this.promociones = [];
    this.promocionId = null;
  }

  get subtotal(): number {
    return this.carrito.reduce((s, i) => s + Number(i.articulo.art_precio) * i.cantidad, 0);
  }

  get descuento(): number {
    const p = this.promociones.find(x => x.prm_id === this.promocionId);
    return p ? Number(p.descuento_calculado) : 0;
  }

  get total(): number { return Math.max(0, this.subtotal - this.descuento); }

  // ---- Cliente y promociones ----
  buscarCliente(): void {
    const q = this.busquedaCliente.trim();
    if (q.length < 2) { this.clientesEncontrados = []; return; }
    this.cafService.buscarClientes(q).subscribe(c => this.clientesEncontrados = c);
  }

  elegirCliente(c: CafCliente | null): void {
    this.cliente = c;
    this.clientesEncontrados = [];
    this.busquedaCliente = '';
    this.recalcularPromos();
  }

  private recalcularPromos(): void {
    if (this.carrito.length === 0) { this.promociones = []; this.promocionId = null; return; }
    this.cafService.promocionesAplicables(
      this.carrito.map(i => i.articulo.art_id), this.subtotal, !!this.cliente
    ).subscribe(p => {
      this.promociones = p;
      if (!p.some(x => x.prm_id === this.promocionId)) this.promocionId = null;
    });
  }

  // ---- Cobro ----
  confirmar(): void {
    if (this.carrito.length === 0) { this.toast.advertencia('El carrito está vacío'); return; }
    if (this.tipoEntrega === 'mesa' && !this.numeroMesa.trim()) { this.toast.advertencia('Indica el número de mesa'); return; }
    this.guardando = true;
    this.cafService.crearVenta({
      items: this.carrito.map(i => ({ articuloId: i.articulo.art_id, cantidad: i.cantidad })),
      tipoEntrega: this.tipoEntrega,
      numeroMesa: this.tipoEntrega === 'mesa' ? this.numeroMesa.trim() : null,
      metodoPago: this.metodoPago,
      clienteId: this.cliente?.cli_id ?? null,
      promocionId: this.promocionId
    }).subscribe({
      next: v => {
        this.guardando = false;
        this.toast.exito(`Venta #${v.vnt_id} registrada`);
        this.vaciar();
        this.cliente = null;
        this.numeroMesa = '';
        this.cafService.listarArticulos().subscribe(a => this.articulos = a.filter(x => x.art_activo)); // stock actualizado
      },
      error: err => {
        this.guardando = false;
        this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar la venta');
      }
    });
  }
}
