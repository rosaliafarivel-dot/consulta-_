import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';

/** Definición de una columna de la tabla de datos. */
export interface ColumnaTabla {
  clave: string;
  titulo: string;
  alineacion?: 'start' | 'end' | 'center';
  numerico?: boolean;
  /** La celda es una URL de imagen (miniatura); si viene vacía se muestra un icono. */
  imagen?: boolean;
}

/** Botón de icono por fila (editar, QR, baja…). Aparece en una columna extra al final. */
export interface AccionTabla {
  id: string;
  /** Nombre de un icono de Ionicons, p. ej. 'qr-code-outline'. */
  icono: string;
  titulo: string;
  tono?: 'primary' | 'danger' | 'success' | 'warning' | 'medium';
  /** Si devuelve false la acción no se muestra en esa fila. */
  visible?: (fila: Record<string, any>) => boolean;
}

const normalizar = (t: unknown): string =>
  String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Tabla de datos semántica, responsiva y accesible. Cabecera fija, filas cebra,
 * columnas numéricas alineadas a la derecha con `num-tabular`, y filas
 * opcionalmente clicables (teclado + ratón) que emiten `filaSeleccionada`.
 */
@Component({
  standalone: false,
  selector: 'app-data-table',
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataTableComponent implements OnChanges, OnDestroy {
  @Input() columnas: ColumnaTabla[] = [];
  @Input() filas: Record<string, any>[] = [];
  @Input() filasClicables = false;
  @Input() mensajeVacio = 'Sin datos';
  @Output() filaSeleccionada = new EventEmitter<Record<string, any>>();
  /** Botones de icono por fila (opcional). Si está vacío la tabla se ve igual que antes. */
  @Input() acciones: AccionTabla[] = [];
  @Output() accionEjecutada = new EventEmitter<{ accion: string; fila: Record<string, any> }>();

  // ── Buscador y paginación integrados ──
  /** Muestra un buscador en la cabecera de la tabla. */
  @Input() buscable = false;
  @Input() placeholderBusqueda = 'Buscar…';
  /** Filas por página. En modo local, 0 = sin paginar. */
  @Input() porPagina = 0;
  /**
   * `true`: la búsqueda y la paginación las hace el servidor. La tabla sólo muestra `filas`, emite
   * `busqueda` / `paginaCambio` y usa `total` y `paginaActual` para el pie.
   */
  @Input() servidor = false;
  @Input() total = 0;
  @Input() paginaActual = 1;
  /** Texto inicial del buscador (para restaurar un filtro). */
  @Input() set textoBusqueda(v: string) { if (v !== this.texto) this.texto = v ?? ''; }
  /** Controles propios de la página (Filtros, Fotos…) a la derecha del buscador. */
  @Output() busqueda = new EventEmitter<string>();
  @Output() paginaCambio = new EventEmitter<number>();

  texto = '';
  paginaLocal = 1;
  visibles: Record<string, any>[] = [];
  totalLocal = 0;
  private firma = '';
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor(private cdr: ChangeDetectorRef) {}

  ngOnChanges(): void { this.recalcular(); }
  ngOnDestroy(): void { clearTimeout(this.temporizador); }

  /** Modo local: filtra por el texto en todas las columnas y recorta a la página actual. */
  private recalcular(): void {
    if (this.servidor) { this.visibles = this.filas; this.totalLocal = this.total; return; }
    // Las páginas pasan arrays nuevos en cada ciclo: sólo se vuelve a la página 1 si cambió el conjunto de datos.
    const firma = `${this.filas.length}|${this.filas[0]?.['id'] ?? ''}|${this.filas[this.filas.length - 1]?.['id'] ?? ''}`;
    if (firma !== this.firma) { this.firma = firma; this.paginaLocal = 1; }
    const q = normalizar(this.texto).trim();
    const claves = this.columnas.filter(c => !c.imagen).map(c => c.clave);
    const coinciden = q
      ? this.filas.filter(f => claves.some(k => normalizar(f[k]).includes(q)))
      : this.filas;
    this.totalLocal = coinciden.length;
    if (this.porPagina > 0) {
      const paginas = Math.max(1, Math.ceil(coinciden.length / this.porPagina));
      if (this.paginaLocal > paginas) this.paginaLocal = paginas;
      const ini = (this.paginaLocal - 1) * this.porPagina;
      this.visibles = coinciden.slice(ini, ini + this.porPagina);
    } else {
      this.visibles = coinciden;
    }
  }

  get paginaMostrada(): number { return this.servidor ? this.paginaActual : this.paginaLocal; }
  /** El pie aparece con el listado del servidor, o cuando hay más filas que las de una página. */
  get hayPie(): boolean { return this.porPagina > 0 && this.totalLocal > 0 && (this.servidor || this.totalLocal > this.porPagina); }

  alEscribir(valor: string): void {
    this.texto = valor;
    if (this.servidor) {
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => this.busqueda.emit(this.texto.trim()), 350);
    } else {
      this.paginaLocal = 1;
      this.recalcular();
    }
  }

  buscarYa(): void {
    if (!this.servidor) return;
    clearTimeout(this.temporizador);
    this.busqueda.emit(this.texto.trim());
  }

  limpiarTexto(): void {
    this.texto = '';
    if (this.servidor) this.busqueda.emit(''); else { this.paginaLocal = 1; this.recalcular(); }
  }

  irAPagina(p: number): void {
    if (this.servidor) { this.paginaCambio.emit(p); return; }
    this.paginaLocal = p;
    this.recalcular();
    this.cdr.markForCheck();
  }

  alineacion(col: ColumnaTabla): 'start' | 'end' | 'center' {
    return col.alineacion ?? (col.numerico ? 'end' : 'start');
  }

  seleccionar(fila: Record<string, any>): void {
    if (this.filasClicables) {
      this.filaSeleccionada.emit(fila);
    }
  }

  accionesDe(fila: Record<string, any>): AccionTabla[] {
    return this.acciones.filter(a => !a.visible || a.visible(fila));
  }

  ejecutar(evento: Event, accion: AccionTabla, fila: Record<string, any>): void {
    // El clic en un icono no debe abrir la ficha de la fila.
    evento.stopPropagation();
    this.accionEjecutada.emit({ accion: accion.id, fila });
  }

  alPresionarTecla(evento: KeyboardEvent, fila: Record<string, any>): void {
    // Enter/espacio sobre un botón de acción lo activa él, no la fila.
    if (evento.target !== evento.currentTarget) return;
    if (!this.filasClicables) return;
    if (evento.key === 'Enter' || evento.key === ' ' || evento.key === 'Spacebar') {
      evento.preventDefault();
      this.filaSeleccionada.emit(fila);
    }
  }
}
