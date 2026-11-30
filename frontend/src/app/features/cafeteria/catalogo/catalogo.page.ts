import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafArticulo, CafCategoria } from '../../../core/models/cafeteria.model';

@Component({
  standalone: false,
  selector: 'app-catalogo-caf',
  templateUrl: './catalogo.page.html',
  styleUrls: ['./catalogo.page.scss']
})
export class CatalogoCafPage implements OnInit {
  vista: 'articulos' | 'categorias' = 'articulos';
  cargando = true;
  categorias: CafCategoria[] = [];
  articulos: CafArticulo[] = [];
  busqueda = '';

  // Artículo
  artFormVisible = false;
  artEditandoId: number | null = null;
  artForm = this.artVacio();
  // Imagen
  archivoElegido: File | null = null;
  vistaPrevia: string | null = null;
  quitarImagenAlGuardar = false;
  private static readonly TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
  private static readonly MAX_BYTES = 2 * 1024 * 1024;

  // Categoría
  catFormVisible = false;
  catEditandoId: number | null = null;
  catNombre = '';

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void { this.recargar(); }

  private artVacio() {
    return { art_categoria_id: null as number | null, art_nombre: '', art_descripcion: '', art_precio: null as number | null, art_stock: 0, art_stock_minimo: 5 };
  }

  recargar(): void {
    this.cargando = true;
    this.cafService.listarCategorias(true).subscribe(c => this.categorias = c);
    this.cafService.listarArticulos(true).subscribe({
      next: a => { this.articulos = a; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el catálogo'); }
    });
  }

  nombreCategoria(id: number): string { return this.categorias.find(c => c.ctg_id === id)?.ctg_nombre ?? '—'; }

  get articulosFiltrados(): CafArticulo[] {
    const q = this.busqueda.trim().toLowerCase();
    return q ? this.articulos.filter(a => a.art_nombre.toLowerCase().includes(q)) : this.articulos;
  }

  // ── Artículos ──
  nuevoArticulo(): void {
    this.artEditandoId = null; this.artForm = this.artVacio(); this.artFormVisible = true; this.limpiarImagen();
  }

  private limpiarImagen(): void {
    if (this.vistaPrevia) { URL.revokeObjectURL(this.vistaPrevia); }
    this.archivoElegido = null; this.vistaPrevia = null; this.quitarImagenAlGuardar = false;
  }

  get articuloEditado(): CafArticulo | undefined {
    return this.artEditandoId ? this.articulos.find(a => a.art_id === this.artEditandoId) : undefined;
  }

  alElegirImagen(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!f) { return; }
    if (!CatalogoCafPage.TIPOS.includes(f.type)) { this.toast.advertencia('Solo se aceptan imágenes JPG, PNG o WebP'); return; }
    if (f.size > CatalogoCafPage.MAX_BYTES) { this.toast.advertencia('La imagen no puede superar 2 MB'); return; }
    this.limpiarImagen();
    this.archivoElegido = f;
    this.vistaPrevia = URL.createObjectURL(f);
  }

  quitarImagen(): void {
    if (this.archivoElegido) { this.limpiarImagen(); } else { this.quitarImagenAlGuardar = true; }
  }

  editarArticulo(a: CafArticulo): void {
    this.artEditandoId = a.art_id;
    this.limpiarImagen();
    this.artForm = {
      art_categoria_id: a.art_categoria_id, art_nombre: a.art_nombre, art_descripcion: a.art_descripcion ?? '',
      art_precio: Number(a.art_precio), art_stock: a.art_stock, art_stock_minimo: a.art_stock_minimo
    };
    this.artFormVisible = true;
  }

  guardarArticulo(): void {
    const f = this.artForm;
    if (!f.art_nombre.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    if (!f.art_categoria_id) { this.toast.advertencia('Elige una categoría'); return; }
    if (f.art_precio === null || isNaN(Number(f.art_precio)) || Number(f.art_precio) < 0) { this.toast.advertencia('Precio inválido'); return; }
    const base = {
      art_categoria_id: f.art_categoria_id, art_nombre: f.art_nombre.trim(), art_descripcion: f.art_descripcion.trim() || null,
      art_precio: Number(f.art_precio), art_stock_minimo: Number(f.art_stock_minimo)
    };
    // El stock solo se fija al crear; después cambia únicamente desde Inventario (con kardex).
    const peticion = this.artEditandoId
      ? this.cafService.actualizarArticulo(this.artEditandoId, base)
      : this.cafService.crearArticulo({ ...base, art_stock: Number(f.art_stock) });
    peticion.subscribe({
      next: a => this.aplicarImagen(a.art_id),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar el artículo')
    });
  }

  /** Tras guardar los datos: sube la imagen nueva o quita la actual, según lo elegido. */
  private aplicarImagen(id: number): void {
    const terminar = (mensaje: string, esAdvertencia = false) => {
      if (esAdvertencia) { this.toast.advertencia(mensaje); } else { this.toast.exito(mensaje); }
      this.artFormVisible = false; this.limpiarImagen(); this.recargar();
    };
    if (this.archivoElegido) {
      this.cafService.subirImagen(id, this.archivoElegido).subscribe({
        next: () => terminar('Artículo guardado'),
        error: err => terminar(`Artículo guardado, pero la imagen falló: ${err?.error?.error?.message ?? 'error al subirla'}`, true)
      });
    } else if (this.quitarImagenAlGuardar) {
      this.cafService.quitarImagen(id).subscribe({
        next: () => terminar('Artículo guardado'),
        error: () => terminar('Artículo guardado, pero no se pudo quitar la imagen', true)
      });
    } else {
      terminar('Artículo guardado');
    }
  }

  alternarArticulo(a: CafArticulo): void {
    this.cafService.actualizarArticulo(a.art_id, { art_activo: !a.art_activo }).subscribe({
      next: () => this.recargar(),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar el artículo')
    });
  }

  // ── Categorías ──
  nuevaCategoria(): void { this.catEditandoId = null; this.catNombre = ''; this.catFormVisible = true; }

  editarCategoria(c: CafCategoria): void { this.catEditandoId = c.ctg_id; this.catNombre = c.ctg_nombre; this.catFormVisible = true; }

  guardarCategoria(): void {
    if (!this.catNombre.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    const datos = { ctg_nombre: this.catNombre.trim() };
    const peticion = this.catEditandoId ? this.cafService.actualizarCategoria(this.catEditandoId, datos) : this.cafService.crearCategoria(datos);
    peticion.subscribe({
      next: () => { this.toast.exito('Categoría guardada'); this.catFormVisible = false; this.recargar(); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar la categoría')
    });
  }

  alternarCategoria(c: CafCategoria): void {
    this.cafService.actualizarCategoria(c.ctg_id, { ctg_activo: !c.ctg_activo }).subscribe({
      next: () => this.recargar(),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar la categoría')
    });
  }
}
