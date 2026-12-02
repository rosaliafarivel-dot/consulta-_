import { Component, OnInit } from '@angular/core';
import { ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedInventarioItem } from '../../../../core/models/almacen-medicamentos.model';

@Component({
  standalone: false,
  selector: 'app-alm-med-inventario',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss'],
})
export class InventarioPage implements OnInit {
  cargando = false;
  error = '';
  buscar = '';
  estadoStock = '';
  vencimiento = '';

  items: AlmMedInventarioItem[] = [];
  seleccionado: AlmMedInventarioItem | null = null;

  columnasProductos: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'descripcion', titulo: 'Producto' },
    { clave: 'stockTotal', titulo: 'Stock', alineacion: 'end', numerico: true },
    { clave: 'proximoVencimiento', titulo: 'Próx. Venc.' },
    { clave: 'estadoStock', titulo: 'Estado' },
  ];

  columnasLotes: ColumnaTabla[] = [
    { clave: 'codigoLote', titulo: 'Lote' },
    { clave: 'fechaVencimiento', titulo: 'Vencimiento' },
    { clave: 'cantidadActual', titulo: 'Disponible', alineacion: 'end', numerico: true },
    { clave: 'precioUnitarioFmt', titulo: 'P. Unit. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'valorActualFmt', titulo: 'Valor (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'proveedor', titulo: 'Proveedor' },
  ];

  constructor(private almService: AlmacenMedicamentosService) {}

  ngOnInit(): void {
    this.cargar();
  }

  get filasProductos(): Record<string, any>[] {
    return this.items.map((p) => ({
      ...p,
      descripcion: `${p.nombre} ${p.concentracion || ''}`.trim(),
      proximoVencimiento: p.proximoVencimiento || '—',
    }));
  }

  get filasLotes(): Record<string, any>[] {
    return (this.seleccionado?.lotes || []).map((l) => ({
      ...l,
      fechaVencimiento: l.fechaVencimiento || 'Sin venc.',
      precioUnitarioFmt: Number(l.precioUnitario).toFixed(4),
      valorActualFmt: Number(l.valorActual || 0).toFixed(2),
      proveedor: l.proveedor || '—',
    }));
  }

  get totalStockBajo(): number {
    return this.items.filter((i) => i.estadoStock === 'STOCK_BAJO').length;
  }

  get totalProximosVencer(): number {
    return this.items.filter((i) => i.estadoVencimiento === 'PROXIMO' || i.estadoVencimiento === 'VENCIDO').length;
  }

  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.almService
      .listarInventario({
        buscar: this.buscar,
        estado_stock: this.estadoStock,
        vencimiento: this.vencimiento,
      })
      .subscribe({
        next: (data) => {
          this.items = data;
          if (this.seleccionado) {
            this.seleccionado = data.find((i) => i.id === this.seleccionado?.id) || null;
          }
          this.cargando = false;
        },
        error: (err) => {
          this.error = err?.error?.error?.message || 'Error al cargar el inventario';
          this.cargando = false;
        },
      });
  }

  seleccionarProducto(fila: Record<string, any>): void {
    this.seleccionado = this.items.find((i) => i.id === fila['id']) || null;
  }

  tonoStock(estado: string): 'success' | 'warning' | 'danger' | 'neutral' {
    if (estado === 'NORMAL') return 'success';
    if (estado === 'STOCK_BAJO') return 'warning';
    if (estado === 'SIN_STOCK') return 'danger';
    return 'neutral';
  }

  tonoVencimiento(estado: string): 'success' | 'warning' | 'danger' | 'neutral' {
    if (estado === 'VIGENTE') return 'success';
    if (estado === 'PROXIMO') return 'warning';
    if (estado === 'VENCIDO') return 'danger';
    return 'neutral';
  }

  exportar(formato: 'pdf' | 'excel'): void {
    const ext = formato === 'pdf' ? 'pdf' : 'xlsx';
    this.almService
      .descargarArchivo(`/reportes/inventario/${formato}`, {
        buscar: this.buscar,
        estado_stock: this.estadoStock,
        vencimiento: this.vencimiento,
      })
      .subscribe((blob) => this.almService.guardarBlob(blob, `inventario-almacen.${ext}`));
  }
}
