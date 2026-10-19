import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Usuario, Rol } from '../../../core/models/usuario.model';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-usuarios',
  templateUrl: './usuarios.page.html',
  styleUrls: ['./usuarios.page.scss']
})
export class UsuariosPage implements OnInit {
  usuarios: Usuario[] = [];
  roles: Rol[] = [];
  filtrados: Usuario[] = [];
  terminoBusqueda = '';
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: Usuario | null = null;
  guardado = false;

  form = { srs_nombre: '', srs_apellido: '', srs_email: '', srs_usuario: '', srs_contrasena: '', srs_rol_id: 1, srs_estado: 'activo' };
  guardando = false;

  constructor(
    private seguridadService: SeguridadService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    combineLatest([
      this.seguridadService.listarUsuarios(),
      this.seguridadService.listarRoles()
    ]).subscribe(([usuarios, roles]) => {
      this.usuarios = usuarios;
      this.roles = roles;
      this.filtrados = usuarios;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    this.filtrados = this.usuarios.filter(u =>
      u.srs_usuario.toLowerCase().includes(t) || u.srs_nombre.toLowerCase().includes(t) ||
      u.srs_apellido.toLowerCase().includes(t) || u.srs_email.toLowerCase().includes(t)
    );
  }

  verDetalle(u: Usuario): void {
    this.seleccionado = u;
    this.form = { srs_nombre: u.srs_nombre, srs_apellido: u.srs_apellido, srs_email: u.srs_email, srs_usuario: u.srs_usuario, srs_contrasena: '', srs_rol_id: u.srs_rol_id, srs_estado: u.srs_estado };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void { this.form = { srs_nombre: '', srs_apellido: '', srs_email: '', srs_usuario: '', srs_contrasena: '', srs_rol_id: this.roles[0]?.rls_id ?? 1, srs_estado: 'activo' }; this.guardado = false; this.vista = 'nuevo'; }

  guardar(): void {
    if (!this.form.srs_nombre || !this.form.srs_apellido || !this.form.srs_email || !this.form.srs_usuario) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    this.guardando = true;

    if (this.vista === 'nuevo') {
      if (!this.form.srs_contrasena) {
        this.guardando = false;
        this.toastService.advertencia('La contraseña es requerida para un usuario nuevo');
        return;
      }
      this.seguridadService.crearUsuario(this.form).subscribe({
        next: () => { this.guardando = false; this.guardado = true; this.cargar(); },
        error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo crear el usuario'); }
      });
    } else if (this.seleccionado) {
      const datos: any = { ...this.form };
      if (!datos.srs_contrasena) delete datos.srs_contrasena;
      this.seguridadService.actualizarUsuario(this.seleccionado.srs_id, datos).subscribe({
        next: () => { this.guardando = false; this.guardado = true; this.cargar(); },
        error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el usuario'); }
      });
    }
  }

  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  nombreRol(rolId: number): string { return this.roles.find(r => r.rls_id === rolId)?.rls_nombre ?? 'Sin rol'; }
  iniciales(u: Usuario): string { return `${u.srs_nombre[0]}${u.srs_apellido[0]}`.toUpperCase(); }
}
