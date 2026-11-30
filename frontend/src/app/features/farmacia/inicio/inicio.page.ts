import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { MapaDepartamento, MapaSucursal, StockInsumo, StockSucursal } from '../../../core/models/farmadoc.model';
import { BOLIVIA_MAPA, BOLIVIA_VIEWBOX } from '../inicio-bolivia-mapa.data';
import { ESTADO_MOV, periodo } from '../farmadoc.util';

interface DeptoVista {
  slug: string;
  code: string;
  nombre: string;
  d: string;
  sucursales: MapaSucursal[];
  activo: boolean;
}

/** "Potosí" -> "potosi": igual que normalizar_nombre_depto() de menu.php. */
const normalizar = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Inicio de Farmacia: mapa de Bolivia con los departamentos que tienen sucursales.
 * Al elegir un departamento se despliega el panel con sus sucursales y el estado de
 * su reporte del mes (portado de menu.php de Farmadoc).
 */
@Component({
  standalone: false,
  selector: 'app-farmacia-inicio',
  templateUrl: './inicio.page.html',
  styleUrls: ['./inicio.page.scss']
})
export class InicioFarmaciaPage implements OnInit {
  @ViewChild('mapaPanel') mapaPanel?: ElementRef<HTMLElement>;
  @ViewChild('detalle') detalle?: ElementRef<HTMLElement>;

  readonly viewBox = BOLIVIA_VIEWBOX;
  readonly estadoMov = ESTADO_MOV;

  cargando = true;
  error = '';
  deptos: DeptoVista[] = [];
  seleccionado: DeptoVista | null = null;
  puedeEditar = false;
  periodoTexto = '';

  // Existencias de la sucursal desplegada
  sucursalAbierta: number | null = null;
  stock: StockSucursal | null = null;
  cargandoStock = false;
  errorStock = '';
  filtroStock: 'todos' | 'bajos' = 'todos';
  busquedaStock = '';
  grupos: { categoria: string; items: StockInsumo[] }[] = [];
  private cacheStock = new Map<number, StockSucursal>();

  etiqueta: { visible: boolean; code: string; nombre: string; x: number; y: number } =
    { visible: false, code: '', nombre: '', x: 0, y: 0 };

  constructor(private farmadoc: FarmadocService, private toast: ToastService) {}

  ngOnInit(): void {
    this.farmadoc.misPermisos().subscribe({
      next: p => (this.puedeEditar = !!p.permisos?.organizacion?.editar),
      error: () => (this.puedeEditar = false)
    });
    this.farmadoc.mapa().subscribe({
      next: m => {
        this.periodoTexto = periodo(m.periodo.mes, m.periodo.anio);
        this.deptos = this.armar(m.departamentos);
        this.cargando = false;
      },
      error: e => {
        this.cargando = false;
        this.error = FarmadocService.mensajeError(e, 'No se pudo cargar el mapa.');
        this.toast.error(this.error);
      }
    });
  }

  /**
   * Une los departamentos de la base con los 9 del mapa. Además del nombre exacto acepta
   * subdivisiones ("Cochabamba Norte" cuenta como Cochabamba), así no quedan fuera del mapa.
   */
  private armar(departamentos: MapaDepartamento[]): DeptoVista[] {
    return BOLIVIA_MAPA.map(m => {
      const base = normalizar(m.nombre);
      const sucursales = departamentos
        .filter(d => {
          const n = normalizar(d.fdd_nombre);
          return n === base || n.startsWith(base + ' ');
        })
        .reduce<MapaSucursal[]>((acc, d) => acc.concat(d.sucursales), []);
      return { ...m, sucursales, activo: sucursales.length > 0 };
    });
  }

  elegir(depto: DeptoVista): void {
    this.seleccionado = this.seleccionado?.slug === depto.slug ? null : depto;
    this.sucursalAbierta = null;
    if (this.seleccionado) {
      // En pantallas angostas el panel queda debajo del mapa: se lleva a la vista.
      setTimeout(() => this.detalle?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
    }
  }

  /** Despliega (o pliega) las existencias de una sucursal. Se piden al servidor sólo la primera vez. */
  abrirSucursal(s: MapaSucursal): void {
    if (this.sucursalAbierta === s.fds_id) { this.sucursalAbierta = null; return; }
    this.sucursalAbierta = s.fds_id;
    this.filtroStock = 'todos';
    this.busquedaStock = '';
    this.errorStock = '';
    const guardado = this.cacheStock.get(s.fds_id);
    if (guardado) { this.stock = guardado; this.filtrarStock(); return; }
    this.stock = null;
    this.grupos = [];
    this.cargandoStock = true;
    this.farmadoc.stockSucursal(s.fds_id).subscribe({
      next: r => {
        this.cacheStock.set(s.fds_id, r);
        if (this.sucursalAbierta !== s.fds_id) return; // el usuario ya abrió otra
        this.stock = r;
        this.cargandoStock = false;
        this.filtrarStock();
      },
      error: e => {
        if (this.sucursalAbierta !== s.fds_id) return;
        this.cargandoStock = false;
        this.errorStock = FarmadocService.mensajeError(e, 'No se pudieron cargar las existencias.');
      }
    });
  }

  reintentarStock(s: MapaSucursal): void {
    this.sucursalAbierta = null;
    this.abrirSucursal(s);
  }

  /** Aplica búsqueda y filtro "bajo mínimo" y agrupa por categoría. */
  filtrarStock(): void {
    const q = normalizar(this.busquedaStock ?? '');
    const items = (this.stock?.insumos ?? []).filter(i =>
      (this.filtroStock === 'todos' || i.bajo_minimo) &&
      (!q || normalizar(i.fdi_nombre).includes(q) || normalizar(i.fdi_categoria).includes(q)));
    const porCategoria = new Map<string, StockInsumo[]>();
    for (const i of items) {
      const lista = porCategoria.get(i.fdi_categoria) ?? [];
      lista.push(i);
      porCategoria.set(i.fdi_categoria, lista);
    }
    this.grupos = Array.from(porCategoria, ([categoria, lista]) => ({ categoria, items: lista }));
  }

  get bajosMinimo(): number {
    return (this.stock?.insumos ?? []).filter(i => i.bajo_minimo).length;
  }
  get periodoStock(): string {
    return this.stock?.periodo ? periodo(this.stock.periodo.mes, this.stock.periodo.anio) : '';
  }

  alTecla(ev: KeyboardEvent, depto: DeptoVista): void {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      this.elegir(depto);
    }
  }

  mostrarEtiqueta(depto: DeptoVista, ev?: MouseEvent | FocusEvent): void {
    if (!depto.activo) return;
    this.etiqueta = { ...this.etiqueta, visible: true, code: depto.code, nombre: depto.nombre };
    if (ev instanceof MouseEvent) this.moverEtiqueta(ev);
    else this.centrarEtiqueta(ev?.target as Element | null);
  }

  moverEtiqueta(ev: MouseEvent): void {
    const caja = this.mapaPanel?.nativeElement.getBoundingClientRect();
    if (!caja) return;
    this.etiqueta = { ...this.etiqueta, x: ev.clientX - caja.left, y: ev.clientY - caja.top };
  }

  /** Con el teclado no hay puntero: la etiqueta va al centro del departamento enfocado. */
  private centrarEtiqueta(el: Element | null): void {
    const caja = this.mapaPanel?.nativeElement.getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    if (!caja || !r) return;
    this.etiqueta = { ...this.etiqueta, x: r.left + r.width / 2 - caja.left, y: r.top + r.height / 2 - caja.top };
  }

  ocultarEtiqueta(): void {
    this.etiqueta = { ...this.etiqueta, visible: false };
  }

  etiquetaAria(d: DeptoVista): string {
    return d.activo
      ? `${d.nombre}, ${d.sucursales.length} ${d.sucursales.length === 1 ? 'sucursal' : 'sucursales'}`
      : `${d.nombre}, sin sucursales registradas`;
  }

  get totalSucursales(): number {
    return this.deptos.reduce((a, d) => a + d.sucursales.length, 0);
  }
  get totalDeptosActivos(): number {
    return this.deptos.filter(d => d.activo).length;
  }
}
