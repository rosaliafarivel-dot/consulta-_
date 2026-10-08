import { Component, OnInit } from '@angular/core';
import { IinAjusteResumen, IinCatalogos, IinFilaInventario } from '../../../core/models/inventario-institucional.model';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-ajustes-iin',
  templateUrl: './ajustes.page.html',
  styleUrls: ['./ajustes.page.scss']
})
export class AjustesIinPage implements OnInit {
  catalogos: IinCatalogos | null = null;
  productos: IinFilaInventario[] = [];
  ajustes: IinAjusteResumen[] = [];
  almacenId: number | '' = '';
  loteId: number | '' = '';
  cantidad: number | null = null;
  tipo = 'MERMA';
  fecha = new Date().toISOString().slice(0, 10);
  motivo = '';
  cargando = false;
  guardando = false;
  readonly tipos = [
    { valor: 'VENCIMIENTO', texto: 'Producto vencido' },
    { valor: 'MERMA', texto: 'Merma o pérdida' },
    { valor: 'DANO', texto: 'Producto dañado' },
    { valor: 'CONTEO', texto: 'Diferencia de conteo' }
  ];

  constructor(private api: InventarioInstitucionalService, private toast: ToastService) {}

  ngOnInit(): void {
    this.api.catalogos().subscribe({ next: c => this.catalogos = c, error: () => this.toast.error('No se pudieron cargar los almacenes') });
    this.cargar();
  }

  get lotes(): { id: number; codigo: string; nombre: string; lote: string; almacen: string; stock: number }[] {
    const almacenNombre = this.catalogos?.almacenes.find(a => a.id === this.almacenId)?.nombre;
    return this.productos.reduce((out, p) => out.concat(p.lotes.filter(l => l.cantidad_actual > 0 && (!almacenNombre || l.almacen === almacenNombre)).map(l => ({ id: l.id, codigo: p.codigo, nombre: p.nombre, lote: l.codigo_lote, almacen: l.almacen, stock: l.cantidad_actual }))), [] as { id: number; codigo: string; nombre: string; lote: string; almacen: string; stock: number }[]);
  }

  stockDisponible(): number | null { return this.lotes.find(l => l.id === this.loteId)?.stock ?? null; }
  textoTipo(tipo: string): string { return this.tipos.find(t => t.valor === tipo)?.texto ?? tipo; }

  cargar(): void {
    this.cargando = true;
    const params: Record<string, string | number> = { todos: '1', solo_con_stock: '1' };
    if (this.almacenId) params['almacen_id'] = this.almacenId;
    this.api.inventario(params).subscribe({
      next: d => { this.productos = d.items; this.cargando = false; if (!this.lotes.some(l => l.id === this.loteId)) this.loteId = ''; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el stock'); }
    });
    const filtros: Record<string, string | number> = { pagina: 1, por_pagina: 100 };
    if (this.almacenId) filtros['almacen_id'] = this.almacenId;
    this.api.ajustes(filtros).subscribe({ next: d => this.ajustes = d.items, error: () => this.toast.error('No se pudo cargar el historial de bajas') });
  }

  guardar(): void {
    if (!this.loteId || !this.cantidad || this.cantidad < 1 || !this.motivo.trim() || this.motivo.trim().length < 5) {
      this.toast.advertencia('Selecciona un lote, indica una cantidad y explica el motivo (mínimo 5 caracteres).'); return;
    }
    const lote = this.lotes.find(l => l.id === this.loteId);
    if (!lote || this.cantidad > lote.stock) { this.toast.advertencia('La cantidad no puede superar las unidades disponibles.'); return; }
    this.guardando = true;
    this.api.crearAjuste({ tipo: this.tipo, fecha: this.fecha, motivo: this.motivo.trim(), items: [{ lote_id: this.loteId, cantidad: this.cantidad }] }).subscribe({
      next: () => { this.guardando = false; this.loteId = ''; this.cantidad = null; this.motivo = ''; this.toast.exito('Baja registrada. El stock se actualizó.'); this.cargar(); },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudo registrar la baja'); }
    });
  }
}




