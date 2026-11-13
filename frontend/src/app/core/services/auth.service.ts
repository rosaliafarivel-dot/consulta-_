import { Injectable } from '@angular/core';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { StorageService } from './storage.service';
import { Usuario, Rol, SesionUsuario } from '../models/usuario.model';
import { Establecimiento } from '../models/medico.model';

interface RespuestaLogin {
  token: string;
  usuario: Usuario;
  rol: Rol;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  constructor(
    private http: HttpClient,
    private storageService: StorageService,
    private location: Location
  ) {}

  iniciarSesion(nombreUsuario: string, contrasena: string, establecimiento?: Establecimiento): Observable<SesionUsuario> {
    return this.http.post<{ data: RespuestaLogin }>(`${environment.apiUrl}/auth/login`, {
      usuario: nombreUsuario,
      contrasena
    }).pipe(
      map(({ data }) => {
        const sesion: SesionUsuario = {
          usuario: data.usuario,
          rol: data.rol,
          token: data.token,
          establecimientoSeleccionado: establecimiento
        };
        this.storageService.guardarSesion(sesion);
        return sesion;
      })
    );
  }

  cerrarSesion(): void {
    this.storageService.cerrarSesion();
  }

  salirAlLogin(): void {
    this.cerrarSesion();
    // Reinicia el estado en memoria, incluidas las vistas y los menús de la cuenta anterior.
    window.location.replace(this.location.prepareExternalUrl('/login'));
  }

  obtenerSesion(): SesionUsuario | null {
    return this.storageService.obtenerSesion<SesionUsuario>();
  }

  estaSesionActiva(): boolean {
    return !!this.obtenerSesion();
  }

  obtenerRolActual(): Rol | null {
    return this.obtenerSesion()?.rol ?? null;
  }

  obtenerUsuarioActual(): Usuario | null {
    return this.obtenerSesion()?.usuario ?? null;
  }

  /** Actualiza datos del usuario guardados en la sesión (p. ej. su foto) sin volver a iniciar sesión. */
  actualizarUsuarioActual(cambios: Partial<Usuario>): void {
    const sesion = this.obtenerSesion();
    if (!sesion) return;
    this.storageService.guardarSesion({ ...sesion, usuario: { ...sesion.usuario, ...cambios } });
  }
}
