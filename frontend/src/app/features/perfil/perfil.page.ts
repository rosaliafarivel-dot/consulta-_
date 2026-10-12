import { Component, OnInit } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ModuloService } from '../../core/services/modulo.service';
import { SeguridadService } from '../../core/services/seguridad.service';
import { UsuarioFotoService } from '../../core/services/usuario-foto.service';
import { Modulo } from '../../core/models/modulo.model';
import { Usuario } from '../../core/models/usuario.model';
import { ToastService } from '../../shared/services/toast.service';

const MAX_BIOGRAFIA = 300;
const MIN_CONTRASENA = 8;

/**
 * «Mi perfil»: cada usuario ve su rol, cargo y las funciones a las que accede, y puede cambiar su
 * foto, nombre, contacto y presentación, y su contraseña. El rol y el cargo los asigna un administrador.
 */
@Component({
  standalone: false,
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss']
})
export class PerfilPage implements OnInit {
  readonly maxBiografia = MAX_BIOGRAFIA;
  readonly minContrasena = MIN_CONTRASENA;

  usuario: Usuario | null = null;
  modulos: Modulo[] = [];

  form = { srs_nombre: '', srs_apellido: '', srs_email: '', srs_telefono: '', srs_biografia: '' };
  guardando = false;
  subiendoFoto = false;

  clave = { actual: '', nueva: '', repetir: '' };
  cambiandoClave = false;

  constructor(
    private auth: AuthService,
    private seguridad: SeguridadService,
    private modulosService: ModuloService,
    private fotos: UsuarioFotoService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.usuario = this.auth.obtenerUsuarioActual();
    if (this.usuario) this.cargarFormulario(this.usuario);
    const rolId = this.auth.obtenerRolActual()?.rls_id;
    if (rolId) {
      this.modulosService.obtenerModulosPorRol(rolId).subscribe({
        next: m => (this.modulos = m),
        error: () => (this.modulos = [])
      });
    }
  }

  get nombreRol(): string { return this.auth.obtenerRolActual()?.rls_nombre ?? ''; }
  get iniciales(): string {
    const u = this.usuario;
    return u ? `${u.srs_nombre.charAt(0)}${u.srs_apellido.charAt(0)}`.toUpperCase() : '?';
  }

  get datosValidos(): boolean {
    const f = this.form;
    return !!f.srs_nombre.trim() && !!f.srs_apellido.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.srs_email.trim())
      && f.srs_biografia.length <= MAX_BIOGRAFIA;
  }

  get hayCambios(): boolean {
    const u = this.usuario;
    if (!u) return false;
    const f = this.form;
    return f.srs_nombre.trim() !== u.srs_nombre || f.srs_apellido.trim() !== u.srs_apellido
      || f.srs_email.trim() !== u.srs_email || f.srs_telefono.trim() !== (u.srs_telefono ?? '')
      || f.srs_biografia.trim() !== (u.srs_biografia ?? '');
  }

  get claveValida(): boolean {
    const c = this.clave;
    return !!c.actual && c.nueva.length >= MIN_CONTRASENA && c.nueva === c.repetir && c.nueva !== c.actual;
  }

  async guardar(): Promise<void> {
    if (!this.datosValidos || !this.hayCambios || this.guardando) return;
    this.guardando = true;
    try {
      const f = this.form;
      const actualizado = await firstValueFrom(this.seguridad.actualizarPerfilPropio({
        srs_nombre: f.srs_nombre.trim(),
        srs_apellido: f.srs_apellido.trim(),
        srs_email: f.srs_email.trim(),
        srs_telefono: f.srs_telefono.trim() || null,
        srs_biografia: f.srs_biografia.trim() || null
      }));
      this.auth.actualizarUsuarioActual({
        srs_nombre: actualizado.srs_nombre, srs_apellido: actualizado.srs_apellido, srs_email: actualizado.srs_email,
        srs_telefono: actualizado.srs_telefono, srs_biografia: actualizado.srs_biografia
      });
      this.usuario = this.auth.obtenerUsuarioActual();
      if (this.usuario) this.cargarFormulario(this.usuario);
      this.toast.exito('Perfil actualizado');
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar el perfil');
    } finally {
      this.guardando = false;
    }
  }

  descartar(): void {
    if (this.usuario) this.cargarFormulario(this.usuario);
  }

  async cambiarContrasena(): Promise<void> {
    if (!this.claveValida || this.cambiandoClave) return;
    this.cambiandoClave = true;
    try {
      await firstValueFrom(this.seguridad.cambiarContrasenaPropia(this.clave.actual, this.clave.nueva));
      this.clave = { actual: '', nueva: '', repetir: '' };
      this.toast.exito('Contraseña actualizada');
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message ?? 'No se pudo cambiar la contraseña');
    } finally {
      this.cambiandoClave = false;
    }
  }

  async alElegirFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo || !this.usuario) return;
    const problema = this.fotos.validarArchivo(archivo);
    if (problema) { this.toast.advertencia(problema); return; }

    this.subiendoFoto = true;
    try {
      const foto = await this.fotos.prepararFoto(archivo);
      await this.aplicarEstadoFoto(await firstValueFrom(this.seguridad.subirFotoPropia(foto)), 'Foto de perfil actualizada');
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar la foto');
    } finally {
      this.subiendoFoto = false;
    }
  }

  async quitarFoto(): Promise<void> {
    if (!this.usuario?.srs_tiene_foto) return;
    this.subiendoFoto = true;
    try {
      await this.aplicarEstadoFoto(await firstValueFrom(this.seguridad.quitarFotoPropia()), 'Foto eliminada');
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message ?? 'No se pudo quitar la foto');
    } finally {
      this.subiendoFoto = false;
    }
  }

  private async aplicarEstadoFoto(estado: { srs_tiene_foto: boolean; srs_foto_version: number | null }, mensaje: string): Promise<void> {
    this.auth.actualizarUsuarioActual(estado);
    this.usuario = this.auth.obtenerUsuarioActual();
    if (this.usuario) this.fotos.invalidar(this.usuario.srs_id);
    this.toast.exito(mensaje);
  }

  private cargarFormulario(u: Usuario): void {
    this.form = {
      srs_nombre: u.srs_nombre, srs_apellido: u.srs_apellido, srs_email: u.srs_email,
      srs_telefono: u.srs_telefono ?? '', srs_biografia: u.srs_biografia ?? ''
    };
  }
}
