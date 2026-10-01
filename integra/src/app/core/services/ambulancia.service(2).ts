import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Ambulancia, PersonalAmbulancia, AmbulanciaProgramacion, ServicioAmbulancia } from '../models/ambulancia.model';

@Injectable({ providedIn: 'root' })
export class AmbulanciaService {

  constructor(private http: HttpClient) {}

  // ── Flota ────────────────────────────────────────────────────────
  listar(): Observable<Ambulancia[]> {
    return this.http.get<{ data: Ambulancia[] }>(`${environment.apiUrl}/ambulancias`).pipe(
      map(({ data }) => data)
    );
  }

  crear(datos: Omit<Ambulancia, 'amb_id'>): Observable<Ambulancia> {
    return this.http.post<{ data: Ambulancia }>(`${environment.apiUrl}/ambulancias`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizar(id: number, datos: Partial<Ambulancia>): Observable<Ambulancia> {
    return this.http.put<{ data: Ambulancia }>(`${environment.apiUrl}/ambulancias/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarUbicacion(id: number, lat: number, lng: number): Observable<Ambulancia> {
    return this.http.put<{ data: Ambulancia }>(`${environment.apiUrl}/ambulancias/${id}/ubicacion`, { amb_lat: lat, amb_lng: lng }).pipe(
      map(({ data }) => data)
    );
  }

  // ── Personal ─────────────────────────────────────────────────────
  listarPersonal(): Observable<PersonalAmbulancia[]> {
    return this.http.get<{ data: PersonalAmbulancia[] }>(`${environment.apiUrl}/ambulancias/personal`).pipe(
      map(({ data }) => data)
    );
  }

  crearPersonal(datos: Omit<PersonalAmbulancia, 'pam_id'>): Observable<PersonalAmbulancia> {
    return this.http.post<{ data: PersonalAmbulancia }>(`${environment.apiUrl}/ambulancias/personal`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarPersonal(id: number, datos: Partial<PersonalAmbulancia>): Observable<PersonalAmbulancia> {
    return this.http.put<{ data: PersonalAmbulancia }>(`${environment.apiUrl}/ambulancias/personal/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  // ── Programación semanal ────────────────────────────────────────
  listarProgramacion(ambulanciaId?: number): Observable<AmbulanciaProgramacion[]> {
    const url = ambulanciaId
      ? `${environment.apiUrl}/ambulancias/programacion?ambulanciaId=${ambulanciaId}`
      : `${environment.apiUrl}/ambulancias/programacion`;
    return this.http.get<{ data: AmbulanciaProgramacion[] }>(url).pipe(
      map(({ data }) => data)
    );
  }

  crearProgramacion(ambulanciaId: number, datos: Omit<AmbulanciaProgramacion, 'apg_id' | 'apg_ambulancia_id'>): Observable<AmbulanciaProgramacion> {
    return this.http.post<{ data: AmbulanciaProgramacion }>(`${environment.apiUrl}/ambulancias/${ambulanciaId}/programacion`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarProgramacion(id: number, datos: Partial<AmbulanciaProgramacion>): Observable<AmbulanciaProgramacion> {
    return this.http.put<{ data: AmbulanciaProgramacion }>(`${environment.apiUrl}/ambulancias/programacion/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  eliminarProgramacion(id: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/ambulancias/programacion/${id}`);
  }

  // ── Servicios (emergencias atendidas / traslados) ───────────────
  listarServicios(filtro?: { ambulanciaId?: number; estado?: string }): Observable<ServicioAmbulancia[]> {
    const params: string[] = [];
    if (filtro?.ambulanciaId) params.push(`ambulanciaId=${filtro.ambulanciaId}`);
    if (filtro?.estado) params.push(`estado=${filtro.estado}`);
    const query = params.length ? `?${params.join('&')}` : '';
    return this.http.get<{ data: ServicioAmbulancia[] }>(`${environment.apiUrl}/servicios-ambulancia${query}`).pipe(
      map(({ data }) => data)
    );
  }

  crearServicio(datos: {
    ambulanciaId: number; personalId?: number | null; tipoServicio: string;
    paciente: string; ci?: string; triajeId?: number | null; origen: string; destino: string; observaciones?: string;
  }): Observable<ServicioAmbulancia> {
    return this.http.post<{ data: ServicioAmbulancia }>(`${environment.apiUrl}/servicios-ambulancia`, datos).pipe(
      map(({ data }) => data)
    );
  }

  finalizarServicio(id: number, observaciones?: string): Observable<ServicioAmbulancia> {
    return this.http.patch<{ data: ServicioAmbulancia }>(`${environment.apiUrl}/servicios-ambulancia/${id}/finalizar`, { observaciones }).pipe(
      map(({ data }) => data)
    );
  }

  cancelarServicio(id: number, motivo?: string): Observable<ServicioAmbulancia> {
    return this.http.patch<{ data: ServicioAmbulancia }>(`${environment.apiUrl}/servicios-ambulancia/${id}/cancelar`, { motivo }).pipe(
      map(({ data }) => data)
    );
  }
}
