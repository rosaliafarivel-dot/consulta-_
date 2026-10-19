import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Usuario, Rol } from '../models/usuario.model';

export interface DatosNuevoUsuario {
  srs_nombre: string;
  srs_apellido: string;
  srs_email: string;
  srs_usuario: string;
  srs_contrasena: string;
  srs_rol_id: number;
  srs_estado?: string;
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
}
