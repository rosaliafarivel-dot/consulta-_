import { Component } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogoItem, NombreCatalogo } from '../../../core/models/activo.model';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-catalogos-activos',
  templateUrl: './catalogos.page.html'
})
export class CatalogosActivosPage {
  editor = false;
  guardando = false;
  readonly singular = { categorias: 'categoría', zonas: 'zona', areas: 'área' };
  tab: NombreCatalogo = 'categorias';
  items: ActivoCatalogoItem[] = [];
  cargando = true;
  editandoId: number | null = null;
  form: Partial<ActivoCatalogoItem> = { nombre: '' };
  readonly titulos: Record<NombreCatalogo, string> = { categorias: 'Categorías', zonas: 'Zonas', areas: 'Áreas' };

  private readonly columnasSimples: ColumnaTabla[] = [{ clave: 'nombre', titulo: 'Nombre' }];
  private readonly columnasAreas: ColumnaTabla[] = [{ clave: 'nombre', titulo: 'Nombre' }, { clave: 'ubicacion', titulo: 'Ubicación' }];
  readonly acciones: AccionTabla[] = [
    { id: 'editar', icono: 'create-outline', titulo: 'Editar', tono: 'primary' },
    { id: 'eliminar', icono: 'trash-outline', titulo: 'Eliminar', tono: 'danger' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService) {}

  get columnas(): ColumnaTabla[] { return this.tab === 'areas' ? this.columnasAreas : this.columnasSimples; }
  get filas() { return this.items.map(i => ({ id: i.id, nombre: i.nombre, ubicacion: i.ubicacion ?? '—' })); }

  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const item = this.items.find(i => i.id === ev.fila['id']);
    if (!item) return;
    if (ev.accion === 'editar') this.editar(item); else this.eliminar(item);
  }

  editarFila(fila: Record<string, any>): void {
    const item = this.items.find(i => i.id === fila['id']);
    if (item) this.editar(item);
  }

  ionViewWillEnter(): void { this.cargar(); }

  cambiarTab(): void { this.cancelar(); this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.items = [];
    this.activos.obtenerCatalogo().subscribe({
      next: c => { this.items = c[this.tab]; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  editar(i: ActivoCatalogoItem): void { this.editor = true; this.editandoId = i.id; this.form = { ...i }; }
  cancelar(): void { this.editor = false; this.editandoId = null; this.form = { nombre: '' }; }

  guardar(): void {
    if (!this.form.nombre?.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    const datos = this.tab === 'areas'
      ? { nombre: this.form.nombre, ubicacion: this.form.ubicacion ?? null, observaciones: this.form.observaciones ?? null }
      : { nombre: this.form.nombre };
    const p = this.editandoId
      ? this.activos.actualizarCatalogo(this.tab, this.editandoId, datos)
      : this.activos.crearCatalogo(this.tab, datos);
    this.guardando = true;
    p.subscribe({
      next: () => { this.guardando = false; this.toast.exito('Guardado'); this.cancelar(); this.cargar(); },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  async eliminar(i: ActivoCatalogoItem): Promise<void> {
    const ok = await this.confirmService.confirmar({
      titulo: 'Eliminar', mensaje: `Se eliminará «${i.nombre}» si no está en uso.`, textoConfirmar: 'Eliminar', peligroso: true
    });
    if (!ok) return;
    this.activos.eliminarCatalogo(this.tab, i.id).subscribe({
      next: () => { this.toast.exito('Eliminado'); this.cargar(); },
      error: e => this.toast.error(mensajeError(e))
    });
  }
}
