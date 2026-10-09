import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BreakpointService } from '../../../core/services/breakpoint.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { UsuarioFotoService } from '../../../core/services/usuario-foto.service';
import { ToastService } from '../../../shared/services/toast.service';

/**
 * Barra superior global (banner). Marca, alternador de tema y chip de usuario
 * (con su foto de perfil, que puede cambiar desde acá) y cierre de sesión.
 */
@Component({
  standalone: false,
  selector: 'app-app-bar',
  templateUrl: './app-bar.component.html',
  styleUrls: ['./app-bar.component.scss']
})
export class AppBarComponent {
  constructor(
    public bp: BreakpointService,
    public theme: ThemeService,
    private auth: AuthService,
    private router: Router,
    private seguridad: SeguridadService,
    private fotos: UsuarioFotoService,
    private toast: ToastService
  ) {}

  subiendoFoto = false;

  get usuarioId(): number | null {
    return this.auth.obtenerUsuarioActual()?.srs_id ?? null;
  }

  get tieneFoto(): boolean {
    return !!this.auth.obtenerUsuarioActual()?.srs_tiene_foto;
  }

  get fotoVersion(): number | null {
    return this.auth.obtenerUsuarioActual()?.srs_foto_version ?? null;
  }

  get nombreUsuario(): string {
    const u = this.auth.obtenerUsuarioActual();
    return u ? `${u.srs_nombre} ${u.srs_apellido}` : 'Invitado';
  }

  get iniciales(): string {
    const u = this.auth.obtenerUsuarioActual();
    if (!u) return '?';
    return `${u.srs_nombre.charAt(0)}${u.srs_apellido.charAt(0)}`.toUpperCase();
  }

  get nombreRol(): string {
    return this.auth.obtenerRolActual()?.rls_nombre ?? '';
  }

  /** El usuario eligió una foto: se recorta, se reduce y se sube; luego se refresca el avatar. */
  async alElegirFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;

    const problema = this.fotos.validarArchivo(archivo);
    if (problema) {
      this.toast.advertencia(problema);
      return;
    }
    const id = this.usuarioId;
    if (id === null) return;

    this.subiendoFoto = true;
    try {
      const foto = await this.fotos.prepararFoto(archivo);
      const estado = await firstValueFrom(this.seguridad.subirFotoPropia(foto));
      this.auth.actualizarUsuarioActual(estado);
      this.fotos.invalidar(id);
      this.toast.exito('Foto de perfil actualizada');
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar la foto');
    } finally {
      this.subiendoFoto = false;
    }
  }

  alternarTema(): void {
    this.theme.alternar();
  }

  cerrarSesion(): void {
    this.auth.cerrarSesion();
    this.router.navigateByUrl('/login');
  }
}
