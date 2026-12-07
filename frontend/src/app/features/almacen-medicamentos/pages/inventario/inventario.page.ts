import { Component } from '@angular/core';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedInventarioItem } from '../../../../core/models/almacen-medicamentos.model';
import { OpcionGlassSelect } from '../../components/glass-select/glass-select.component';

@Component({
  standalone: false,
  selector: 'app-alm-med-inventario',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss'],
})
export class InventarioPage {
  cargando = false;
  error = '';

  buscar = '';
  estadoStock = '';
  vencimiento = '';
  grupoFiltro = '';
  masFiltrosAbierto = false;
  kpiActivo: 'TODOS' | 'OPTIMO' | 'CRITICO' = 'TODOS';

  items: AlmMedInventarioItem[] = [];
  seleccionado: AlmMedInventarioItem | null = null;

  pagina = 1;
  readonly porPagina = 15;

  readonly opcionesEstadoStock: OpcionGlassSelect[] = [
    { valor: '', etiqueta: 'Todos' },
    { valor: 'NORMAL', etiqueta: 'Normal' },
    { valor: 'STOCK_BAJO', etiqueta: 'Stock bajo' },
    { valor: 'SIN_STOCK', etiqueta: 'Sin stock' },
  ];

  readonly opcionesVencimiento: OpcionGlassSelect[] = [
    { valor: '', etiqueta: 'Todos' },
    { valor: 'VIGENTE', etiqueta: 'Vigente' },
    { valor: 'PROXIMO', etiqueta: 'Próximo (<= 90 días)' },
    { valor: 'VENCIDO', etiqueta: 'Vencido' },
  ];

  get opcionesGrupos(): OpcionGlassSelect[] {
    return [
      { valor: '', etiqueta: 'Todos los grupos' },
      ...this.gruposDisponibles.map((g) => ({ valor: g, etiqueta: g })),
    ];
  }

  constructor(private almService: AlmacenMedicamentosService) {}

  ionViewWillEnter(): void {
    this.cargar();
  }

  get gruposDisponibles(): string[] {
    const set = new Set<string>();
    for (const i of this.items) {
      if (i.grupoProducto) set.add(i.grupoProducto);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  get totalProductos(): number {
    return this.items.length;
  }

  get totalOptimo(): number {
    return this.items.filter((i) => i.estadoStock === 'NORMAL').length;
  }

  get totalCritico(): number {
    return this.items.filter(
      (i) =>
        i.estadoStock === 'STOCK_BAJO' ||
        i.estadoStock === 'SIN_STOCK' ||
        i.estadoVencimiento === 'PROXIMO' ||
        i.estadoVencimiento === 'VENCIDO',
    ).length;
  }

  get cantidadFiltrosSecundarios(): number {
    return this.grupoFiltro ? 1 : 0;
  }

  get itemsFiltrados(): AlmMedInventarioItem[] {
    let lista = this.items;

    if (this.kpiActivo === 'OPTIMO') {
      lista = lista.filter((i) => i.estadoStock === 'NORMAL');
    } else if (this.kpiActivo === 'CRITICO') {
      lista = lista.filter(
        (i) =>
          i.estadoStock === 'STOCK_BAJO' ||
          i.estadoStock === 'SIN_STOCK' ||
          i.estadoVencimiento === 'PROXIMO' ||
          i.estadoVencimiento === 'VENCIDO',
      );
    }

    if (this.grupoFiltro) {
      lista = lista.filter((i) => i.grupoProducto === this.grupoFiltro);
    }

    const q = this.buscar.trim().toLowerCase();
    if (q) {
      lista = lista.filter(
        (i) =>
          i.codigo.toLowerCase().includes(q) ||
          i.nombre.toLowerCase().includes(q) ||
          (i.concentracion || '').toLowerCase().includes(q) ||
          (i.grupoProducto || '').toLowerCase().includes(q),
      );
    }

    return lista;
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.itemsFiltrados.length / this.porPagina));
  }

  get itemsPagina(): AlmMedInventarioItem[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.itemsFiltrados.slice(inicio, inicio + this.porPagina);
  }

  get valorTotalSeleccionado(): number {
    if (!this.seleccionado) return 0;
    return this.seleccionado.lotes.reduce((acc, l) => acc + Number(l.valorActual || 0), 0);
  }

  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.almService
      .listarInventario({
        estado_stock: this.estadoStock,
        vencimiento: this.vencimiento,
      })
      .subscribe({
        next: (data) => {
          this.items = data;
          this.pagina = 1;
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

  seleccionarKpi(kpi: 'TODOS' | 'OPTIMO' | 'CRITICO'): void {
    this.kpiActivo = this.kpiActivo === kpi && kpi !== 'TODOS' ? 'TODOS' : kpi;
    this.pagina = 1;
  }

  limpiarFiltros(): void {
    this.buscar = '';
    this.estadoStock = '';
    this.vencimiento = '';
    this.grupoFiltro = '';
    this.kpiActivo = 'TODOS';
    this.pagina = 1;
    this.cargar();
  }

  seleccionarProducto(item: AlmMedInventarioItem): void {
    this.seleccionado = item;
  }

  nombreCompleto(item: AlmMedInventarioItem): string {
    const nombre = (item.nombre || '').trim();
    const conc = (item.concentracion || '').trim();
    if (conc && !nombre.toLowerCase().includes(conc.toLowerCase())) {
      return `${nombre} ${conc}`;
    }
    return nombre;
  }

  cambiarPagina(delta: number): void {
    const nueva = this.pagina + delta;
    if (nueva >= 1 && nueva <= this.totalPaginas) {
      this.pagina = nueva;
    }
  }

  claseEstadoStock(estado: string): string {
    if (estado === 'NORMAL') return 'aprobada';
    if (estado === 'SIN_STOCK') return 'rechazada';
    if (estado === 'STOCK_BAJO') return '';
    return 'resuelta';
  }

  claseEstadoVencimiento(estado: string): string {
    if (estado === 'VIGENTE') return 'aprobada';
    if (estado === 'VENCIDO') return 'rechazada';
    if (estado === 'PROXIMO') return '';
    return 'resuelta';
  }

  exportar(formato: 'pdf' | 'excel'): void {
    const ext = formato === 'pdf' ? 'pdf' : 'xlsx';
    this.almService
      .descargarArchivo(`/reportes/inventario/${formato}`, {
        grupo: this.grupoFiltro,
        kpi: this.kpiActivo,
        buscar: this.buscar,
        estado_stock: this.estadoStock,
        vencimiento: this.vencimiento,
      })
      .subscribe((blob) => this.almService.guardarBlob(blob, `inventario-almacen.${ext}`));
  }
}
