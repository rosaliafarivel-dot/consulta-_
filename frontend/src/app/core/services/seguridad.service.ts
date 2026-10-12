import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  DatosPerfilPropio, FotoUsuarioEstado, PermisosUsuario, Rol, Usuario, ZonaAsignable
} from '../models/usuario.model';

export interface DatosNuevoUsuario {
  srs_nombre: string;
  srs_apellido: string;
  srs_email: string;
  srs_usuario: string;
  srs_contrasena: string;
  srs_rol_id: number;
  srs_estado?: string;
  srs_cargo?: string | null;
  srs_telefono?: string | null;
  /** Zonas de activos fijos a asignar al crear (opcional). */
  srs_zonas_ids?: number[];
}

/** Excepción de módulo por usuario: lo que se le da o se le quita respecto de su rol. */
export interface ExcepcionModulo {
  moduloId: number;
  permitido: boolean;
}

@Injectable({ providedIn: 'root' })
export class SeguridadService {

  constructor(private http: HttpClient) {}

  listarUsuarios(): Observable<Usuario[]> {
    return this.http.get<{ data: Usuario[] }>(`${environment.apiUrl}/usuarios`).pipe(
      map(({ data }) => data)
    );
  }

  listarRoles(): Observable<Rol[]> {
    return this.http.get<{ data: Rol[] }>(`${environment.apiUrl}/roles`).pipe(
      map(({ data }) => data)
    );
  }

  crearRol(datos: Partial<Rol>): Observable<Rol> {
    return this.http.post<{ data: Rol }>(`${environment.apiUrl}/roles`, datos).pipe(map(({ data }) => data));
  }

  actualizarRol(id: number, datos: Partial<Rol>): Observable<Rol> {
    return this.http.put<{ data: Rol }>(`${environment.apiUrl}/roles/${id}`, datos).pipe(map(({ data }) => data));
  }

  crearUsuario(datos: DatosNuevoUsuario): Observable<Usuario> {
    return this.http.post<{ data: Usuario }>(`${environment.apiUrl}/usuarios`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarUsuario(id: number, datos: Partial<DatosNuevoUsuario>): Observable<Usuario> {
    return this.http.put<{ data: Usuario }>(`${environment.apiUrl}/usuarios/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  // ── Zonas de activos fijos ─────────────────────────────────────────

  listarZonas(): Observable<ZonaAsignable[]> {
    return this.http.get<{ data: ZonaAsignable[] }>(`${environment.apiUrl}/activos/zonas`).pipe(
      map(({ data }) => data)
    );
  }

  asignarZonas(usuarioId: number, zonaIds: number[]): Observable<number[]> {
    return this.http.put<{ data: { zonaIds: number[] } }>(`${environment.apiUrl}/usuarios/${usuarioId}/zonas`, { zonaIds }).pipe(
      map(({ data }) => data.zonaIds)
    );
  }

  // ── Permisos (módulos) por usuario ─────────────────────────────────

  obtenerPermisos(usuarioId: number): Observable<PermisosUsuario> {
    return this.http.get<{ data: PermisosUsuario }>(`${environment.apiUrl}/usuarios/${usuarioId}/permisos`).pipe(
      map(({ data }) => data)
    );
  }

  guardarPermisos(usuarioId: number, excepciones: ExcepcionModulo[]): Observable<PermisosUsuario> {
    return this.http.put<{ data: PermisosUsuario }>(`${environment.apiUrl}/usuarios/${usuarioId}/permisos`, { excepciones }).pipe(
      map(({ data }) => data)
    );
  }

  // ── Foto de perfil ─────────────────────────────────────────────────

  subirFoto(usuarioId: number, foto: Blob): Observable<FotoUsuarioEstado> {
    return this.http.put<{ data: FotoUsuarioEstado }>(`${environment.apiUrl}/usuarios/${usuarioId}/foto`, this.formulario(foto)).pipe(
      map(({ data }) => data)
    );
  }

  quitarFoto(usuarioId: number): Observable<FotoUsuarioEstado> {
    return this.http.delete<{ data: FotoUsuarioEstado }>(`${environment.apiUrl}/usuarios/${usuarioId}/foto`).pipe(
      map(({ data }) => data)
    );
  }

  // ── Perfil propio ──────────────────────────────────────────────────

  actualizarPerfilPropio(datos: DatosPerfilPropio): Observable<Usuario> {
    return this.http.put<{ data: Usuario }>(`${environment.apiUrl}/usuarios/yo`, datos).pipe(map(({ data }) => data));
  }

  cambiarContrasenaPropia(contrasenaActual: string, contrasenaNueva: string): Observable<void> {
    return this.http.put<unknown>(`${environment.apiUrl}/usuarios/yo/contrasena`, { contrasenaActual, contrasenaNueva }).pipe(map(() => undefined));
  }

  quitarFotoPropia(): Observable<FotoUsuarioEstado> {
    return this.http.delete<{ data: FotoUsuarioEstado }>(`${environment.apiUrl}/usuarios/yo/foto`).pipe(map(({ data }) => data));
  }

  /** La foto de quien inició sesión: no requiere ser administrador. */
  subirFotoPropia(foto: Blob): Observable<FotoUsuarioEstado> {
    return this.http.put<{ data: FotoUsuarioEstado }>(`${environment.apiUrl}/usuarios/yo/foto`, this.formulario(foto)).pipe(
      map(({ data }) => data)
    );
  }

  private formulario(foto: Blob): FormData {
    const datos = new FormData();
    datos.append('file', foto, 'foto.jpg');
    return datos;
  }
}
