import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { IinCatalogos, IinFilaInventario, IinInventario } from '../../../core/models/inventario-institucional.model';

/** Existencias por producto con el detalle de sus lotes (FEFO: vence primero, sale primero). */
@Component({
  standalone: false,
  selector: 'app-inventario-iin',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioIinPage implements OnInit, OnDestroy {
  readonly porPagina = 50;
  cargando = true;
  exportando = false;
  puedeSupervisar = false;
  datos: IinInventario | null = null;
  catalogos: IinCatalogos | null = null;
  expandidos = new Set<number>();
  get grupos(): string[] { return this.catalogos?.grupos ?? []; }

  buscar = '';
  partida = '';
  almacenId: number | '' = '';
  grupo = '';
  estadoStock = '';
  vencimiento = '';
  soloConStock = true;
  pagina = 1;

  private busqueda$ = new Subject<string>();
  private sub = new Subscription();

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void {
    this.puedeSupervisar = this.api.puedeSupervisar;
    this.api.catalogos().subscribe({ next: c => this.catalogos = c, error: () => this.toast.error('No se pudieron cargar los catálogos') });
    this.sub.add(this.busqueda$.pipe(debounceTime(350), distinctUntilChanged()).subscribe(() => this.filtrar()));
    this.cargar();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }

  alEscribir(valor: string): void { this.buscar = valor; this.busqueda$.next(valor.trim()); }
  filtrar(): void { this.pagina = 1; this.cargar(); }

  private params(extra: Record<string, string | number> = {}): Record<string, string | number | boolean> {
    return {
      buscar: this.buscar.trim(), almacen_id: this.almacenId, partida: this.partida, grupo: this.grupo, estado_stock: this.estadoStock,
      vencimiento: this.vencimiento, solo_con_stock: this.soloConStock ? '1' : '', ...extra
    };
  }

  cargar(): void {
    this.cargando = true;
    this.api.inventario(this.params({ pagina: this.pagina, por_pagina: this.porPagina })).subscribe({
      next: d => { this.datos = d; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el inventario'); }
    });
  }

  cambiarPagina(p: number): void { this.pagina = p; this.expandidos.clear(); this.cargar(); }
  alternar(f: IinFilaInventario): void { if (this.expandidos.has(f.id)) { this.expandidos.delete(f.id); } else { this.expandidos.add(f.id); } }

  tonoStock(f: IinFilaInventario): 'success' | 'warning' | 'danger' {
    return f.estado_stock === 'SIN_STOCK' ? 'danger' : f.estado_stock === 'STOCK_BAJO' ? 'warning' : 'success';
  }
  textoStock(f: IinFilaInventario): string { return f.estado_stock === 'SIN_STOCK' ? 'Sin stock' : f.estado_stock === 'STOCK_BAJO' ? 'Stock bajo' : 'Normal'; }
  tonoVenc(e: string): 'success' | 'warning' | 'danger' | 'neutral' { return e === 'VENCIDO' ? 'danger' : e === 'PROXIMO' ? 'warning' : e === 'VIGENTE' ? 'success' : 'neutral'; }
  textoVenc(e: string): string { return ({ VENCIDO: 'Vencido', PROXIMO: 'Por vencer', VIGENTE: 'Vigente', SIN_VENCIMIENTO: 'Sin vencimiento' } as Record<string, string>)[e] ?? e; }

  private resumenFiltros(): string {
    const alm = this.catalogos?.almacenes.find(a => a.id === this.almacenId)?.nombre;
    const p = [alm, this.buscar && `Búsqueda: ${this.buscar}`, this.partida && `Partida ${this.partida}`, this.grupo, this.estadoStock && `Stock: ${this.estadoStock}`,
      this.vencimiento && `Vencimiento: ${this.vencimiento}`, this.soloConStock && 'Solo con stock'].filter(Boolean);
    return p.join(' · ');
  }

  private todos(accion: (filas: IinFilaInventario[]) => void | Promise<void>): void {
    this.exportando = true;
    this.api.inventario(this.params({ todos: '1' })).subscribe({
      next: async d => { try { await accion(d.items); } finally { this.exportando = false; } },
      error: () => { this.exportando = false; this.toast.error('No se pudo preparar la exportación'); }
    });
  }

  async editarMinimo(f: IinFilaInventario): Promise<void> {
    // Con un almacén filtrado se edita el mínimo de ESE almacén; sin filtro, el mínimo general del producto.
    const almacen = this.almacenId ? this.catalogos?.almacenes.find(a => a.id === this.almacenId)?.nombre : null;
    const alerta = await this.alertas.create({
      header: almacen ? `Stock mínimo en ${almacen}` : 'Stock mínimo general', subHeader: f.nombre,
      message: almacen
        ? 'Con este nivel o menos en este almacén aparece «Stock bajo». Déjalo vacío para volver al mínimo general.'
        : 'Rige en los almacenes que no tienen un mínimo propio. Para fijar uno por almacén, filtra primero por almacén.',
      inputs: [{ name: 'minimo', type: 'number', min: 0, value: f.stock_minimo, placeholder: almacen ? 'Vacío = usar el general' : '' }],
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Guardar', role: 'confirm' }]
    });
    await alerta.present();
    const r = await alerta.onDidDismiss();
    if (r.role !== 'confirm') { return; }
    const crudo = String(r.data?.values?.minimo ?? '').trim();
    const n = crudo === '' ? null : Number(crudo);
    if (n === null && !almacen) { this.toast.advertencia('Ingresa el mínimo general'); return; }
    if (n !== null && (!Number.isInteger(n) || n < 0)) { this.toast.advertencia('Ingresa un entero mayor o igual a 0'); return; }
    this.api.stockMinimo(f.id, n, this.almacenId || null).subscribe({
      next: () => { this.toast.exito('Stock mínimo actualizado'); this.cargar(); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar')
    });
  }

  /** Hoja para el conteo físico: una fila por lote con stock y la columna «Conteo físico» vacía para llenar. */
  hojaDeConteo(): void {
    this.api.inventario(this.params({ todos: '1', solo_con_stock: '1' })).subscribe({
      next: d => {
        const filas: (string | number)[][] = [];
        d.items.forEach(f => f.lotes.forEach(l => filas.push([f.codigo, f.nombre + (f.concentracion ? ` ${f.concentracion}` : ''), l.almacen, l.codigo_lote,
          l.fecha_vencimiento ?? '', l.cantidad_actual, '', ''])));
        if (!filas.length) { this.toast.advertencia('No hay lotes con stock para contar'); return; }
        this.pdf.csv(`hoja-conteo-${new Date().toISOString().slice(0, 10)}`,
          ['LINAME', 'Producto', 'Almacén', 'Lote', 'Vencimiento', 'Stock sistema', 'Conteo físico', 'Diferencia'], filas);
      },
      error: () => this.toast.error('No se pudo preparar la hoja de conteo')
    });
  }

  exportarPdf(): void {
    this.todos(async filas => {
      if (filas.length > 1500) { this.toast.advertencia('Son demasiadas filas para PDF: filtra más o usa Excel'); return; }
      await this.pdf.inventario(filas, this.resumenFiltros());
    });
  }

  exportarExcel(): void {
    this.todos(filas => {
      this.pdf.csv(`inventario-${new Date().toISOString().slice(0, 10)}`,
        ['Partida', 'LINAME', 'Producto', 'Concentración', 'Forma', 'Unidad', 'Grupo', 'Stock', 'Stock mínimo', 'Próx. vencimiento', 'Estado stock', 'Estado vencimiento', 'Valor (Bs)'],
        filas.map(f => [f.partida?.codigo ?? '', f.codigo, f.nombre, f.concentracion ?? '', f.forma_farmaceutica ?? '', f.unidad_presentacion, f.grupo_producto ?? '',
          f.stock_total, f.stock_minimo, f.proximo_vencimiento ?? '', f.estado_stock, f.estado_vencimiento, f.valor_total]));
    });
  }
}
