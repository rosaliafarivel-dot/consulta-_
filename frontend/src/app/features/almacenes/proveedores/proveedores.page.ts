import { Component, OnInit } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Proveedor } from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-proveedores-almacen',
  templateUrl: './proveedores.page.html',
  styleUrls: ['./proveedores.page.scss']
})
export class ProveedoresPage implements OnInit {
  cargando = true;
  proveedores: Proveedor[] = [];
  mostrarInactivos = false;
  busqueda = '';

  editandoId: number | null = null;
  formVisible = false;
  form = { prv_nombre: '', prv_direccion: '', prv_telefono: '', prv_correo: '' };

  constructor(private almacenService: AlmacenService, private toastService: ToastService) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.almacenService.listarProveedores(this.mostrarInactivos).subscribe({
      next: p => { this.proveedores = p; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudieron cargar los proveedores'); }
    });
  }

  get filas(): Proveedor[] {
    const q = this.busqueda.trim().toLowerCase();
    return q ? this.proveedores.filter(p => p.prv_nombre.toLowerCase().includes(q)) : this.proveedores;
  }

  nuevo(): void {
    this.editandoId = null;
    this.form = { prv_nombre: '', prv_direccion: '', prv_telefono: '', prv_correo: '' };
    this.formVisible = true;
  }

  editar(p: Proveedor): void {
    this.editandoId = p.prv_id;
    this.form = { prv_nombre: p.prv_nombre, prv_direccion: p.prv_direccion, prv_telefono: p.prv_telefono, prv_correo: p.prv_correo };
    this.formVisible = true;
  }

  guardar(): void {
    if (!this.form.prv_nombre.trim()) { this.toastService.advertencia('El nombre es obligatorio'); return; }
    const peticion = this.editandoId
      ? this.almacenService.actualizarProveedor(this.editandoId, this.form)
      : this.almacenService.crearProveedor(this.form);
    peticion.subscribe({
      next: () => { this.toastService.exito('Proveedor guardado'); this.formVisible = false; this.recargar(); },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el proveedor')
    });
  }

  alternarActivo(p: Proveedor): void {
    this.almacenService.actualizarProveedor(p.prv_id, { prv_activo: !p.prv_activo }).subscribe({
      next: () => this.recargar(),
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el proveedor')
    });
  }
}
