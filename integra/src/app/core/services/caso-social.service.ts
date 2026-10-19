import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { CasoSocial, CasoSocialSeguimiento, CasoSocialDerivacion, EstadoCasoSocial, EstadoDerivacion } from '../models/caso-social.model';

@Injectable({ providedIn: 'root' })
export class CasoSocialService {

  constructor(private http: HttpClient) {}

  listar(): Observable<CasoSocial[]> {
    return this.http.get<{ data: CasoSocial[] }>(`${environment.apiUrl}/trabajo-social/casos`).pipe(
      map(({ data }) => data)
    );
  }

  obtener(id: number): Observable<CasoSocial> {
    return this.http.get<{ data: CasoSocial }>(`${environment.apiUrl}/trabajo-social/casos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  crear(datos: Partial<CasoSocial>): Observable<CasoSocial> {
    return this.http.post<{ data: CasoSocial }>(`${environment.apiUrl}/trabajo-social/casos`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEstado(id: number, estado: EstadoCasoSocial): Observable<CasoSocial> {
    return this.http.patch<{ data: CasoSocial }>(`${environment.apiUrl}/trabajo-social/casos/${id}/estado`, { estado }).pipe(
      map(({ data }) => data)
    );
  }

  agregarSeguimiento(casoId: number, nota: string, trabajadorSocial: string): Observable<CasoSocialSeguimiento> {
    return this.http.post<{ data: CasoSocialSeguimiento }>(`${environment.apiUrl}/trabajo-social/casos/${casoId}/seguimiento`, { nota, trabajadorSocial }).pipe(
      map(({ data }) => data)
    );
  }

  crearDerivacion(casoId: number, institucion: string, motivo: string): Observable<CasoSocialDerivacion> {
    return this.http.post<{ data: CasoSocialDerivacion }>(`${environment.apiUrl}/trabajo-social/casos/${casoId}/derivaciones`, { institucion, motivo }).pipe(
      map(({ data }) => data)
    );
  }

  actualizarDerivacion(id: number, estado: EstadoDerivacion): Observable<CasoSocialDerivacion> {
    return this.http.patch<{ data: CasoSocialDerivacion }>(`${environment.apiUrl}/trabajo-social/derivaciones/${id}`, { estado }).pipe(
      map(({ data }) => data)
    );
  }
}
