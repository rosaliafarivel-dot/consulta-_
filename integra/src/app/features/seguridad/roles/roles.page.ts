import { Component, OnInit } from '@angular/core';
import { Rol } from '../../../core/models/usuario.model';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-roles',
  templateUrl: './roles.page.html',
  styleUrls: ['./roles.page.scss']
})
export class RolesPage implements OnInit {
  roles: Rol[] = [];
  filtrados: Rol[] = [];
  terminoBusqueda = '';
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: Rol | null = null;
  guardado = false;

  form = { rls_nombre: '', rls_codigo: '', rls_descripcion: '', rls_estado: 'activo' };

  guardando = false;

  constructor(private seguridadService: SeguridadService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.seguridadService.listarRoles().subscribe(roles => {
      this.roles = roles;
      this.filtrados = roles;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    this.filtrados = this.roles.filter(r =>
      r.rls_nombre.toLowerCase().includes(t) || r.rls_codigo.toLowerCase().includes(t) || r.rls_descripcion.toLowerCase().includes(t)
    );
  }

  verDetalle(r: Rol): void {
    this.seleccionado = r;
    this.form = { rls_nombre: r.rls_nombre, rls_codigo: r.rls_codigo, rls_descripcion: r.rls_descripcion, rls_estado: r.rls_estado };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void { this.form = { rls_nombre: '', rls_codigo: '', rls_descripcion: '', rls_estado: 'activo' }; this.guardado = false; this.vista = 'nuevo'; }

  guardar(): void {
    if (!this.form.rls_nombre || !this.form.rls_codigo) {
      this.toastService.advertencia('Completa nombre y código');
      return;
    }
    this.guardando = true;
    const accion = this.seleccionado
      ? this.seguridadService.actualizarRol(this.seleccionado.rls_id, this.form)
      : this.seguridadService.crearRol(this.form);
    accion.subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el rol');
      }
    });
  }

  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }
}
