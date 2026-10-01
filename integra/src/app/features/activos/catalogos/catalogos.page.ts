import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogoItem, NombreCatalogo } from '../../../core/models/activo.model';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-catalogos-activos',
  templateUrl: './catalogos.page.html'
})
export class CatalogosActivosPage implements OnInit {
  tab: NombreCatalogo = 'categorias';
  items: ActivoCatalogoItem[] = [];
  cargando = true;
  editandoId: number | null = null;
  form: Partial<ActivoCatalogoItem> = { nombre: '' };
  readonly titulos: Record<NombreCatalogo, string> = { categorias: 'Categorías', zonas: 'Zonas', areas: 'Áreas' };

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService) {}

  ngOnInit(): void { this.cargar(); }

  cambiarTab(): void { this.cancelar(); this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.activos.obtenerCatalogo().subscribe({
      next: c => { this.items = c[this.tab]; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  editar(i: ActivoCatalogoItem): void { this.editandoId = i.id; this.form = { ...i }; }
  cancelar(): void { this.editandoId = null; this.form = { nombre: '' }; }

  guardar(): void {
    if (!this.form.nombre?.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    const datos = this.tab === 'areas'
      ? { nombre: this.form.nombre, ubicacion: this.form.ubicacion ?? null, observaciones: this.form.observaciones ?? null }
      : { nombre: this.form.nombre };
    const p = this.editandoId
      ? this.activos.actualizarCatalogo(this.tab, this.editandoId, datos)
      : this.activos.crearCatalogo(this.tab, datos);
    p.subscribe({
      next: () => { this.toast.exito('Guardado'); this.cancelar(); this.cargar(); },
      error: e => this.toast.error(mensajeError(e))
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
