import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';

export interface PacienteEnfermeria { id: number; nombreCompleto: string; numeroDocumento: string | null; }
@Injectable({ providedIn: 'root' })
export class EnfermeriaService {
  private readonly url = `${environment.apiUrl}/enfermeria`;
  constructor(private http: HttpClient, private auth: AuthService) {}
  private data<T>(request: Observable<{ data: T }>): Observable<T> { return request.pipe(map(r => r.data)); }
  pacientes(q = ''): Observable<PacienteEnfermeria[]> { return this.data(this.http.get<{data: PacienteEnfermeria[]}>(`${this.url}/pacientes`, { params: { q } })); }
  listar<T>(recurso: string, personaId?: number): Observable<T[]> { let params = new HttpParams(); if (personaId) params = params.set('personaId', personaId); return this.data(this.http.get<{data: T[]}>(`${this.url}/${recurso}`, { params })); }
  crear<T>(recurso: string, payload: unknown): Observable<T> { return this.data(this.http.post<{data: T}>(`${this.url}/${recurso}`, payload)); }
  actualizar<T>(recurso: string, id: number, payload: unknown): Observable<T> { return this.data(this.http.patch<{data: T}>(`${this.url}/${recurso}/${id}`, payload)); }
  prescripciones(personaId?: number): Observable<any[]> { let params = new HttpParams(); if (personaId) params = params.set('personaId', personaId); return this.data(this.http.get<{data: any[]}>(`${this.url}/prescripciones`, { params })); }
  usuarios(): Observable<any[]> {
    const url = this.auth.obtenerRolActual()?.rls_codigo === 'enfermeria_exclusiva'
      ? `${this.url}/usuarios-turnos` : `${environment.apiUrl}/usuarios`;
    return this.data(this.http.get<{ data: any[] }>(url));
  }
  alertas(personaId?: number): Observable<any[]> { return this.listar<any>('alertas', personaId); }
  produccion(fecha: string): Observable<any[]> { return this.data(this.http.get<{data: any[]}>(`${this.url}/produccion`, { params: { fecha } })); }
  guardarProduccion(payload: unknown): Observable<any> { return this.data(this.http.post<{data: any}>(`${this.url}/produccion`, payload)); }
  pedidos(): Observable<any[]> { return this.data(this.http.get<{data: any[]}>(`${this.url}/pedidos`)); }
  crearPedido(payload: unknown): Observable<any> { return this.data(this.http.post<{data: any}>(`${this.url}/pedidos`, payload)); }
}
