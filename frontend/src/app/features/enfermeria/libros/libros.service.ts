import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** Cuadernos de internación y emergencia, e informe diario de producción por servicios. */
@Injectable({ providedIn: 'root' })
export class LibrosService {
  private readonly url = `${environment.apiUrl}/enfermeria/libros`;
  constructor(private http: HttpClient) {}
  private params(q?: Record<string, unknown>): HttpParams {
    let p = new HttpParams();
    Object.entries(q || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v)); });
    return p;
  }
  private get<T>(path: string, q?: Record<string, unknown>): Observable<T> { return this.http.get<{ data: T }>(`${this.url}/${path}`, { params: this.params(q) }).pipe(map(r => r.data)); }
  private send<T>(method: 'post' | 'patch' | 'put', path: string, body?: unknown): Observable<T> {
    const url = `${this.url}/${path}`;
    const req = method === 'post' ? this.http.post<{ data: T }>(url, body) : method === 'patch' ? this.http.patch<{ data: T }>(url, body) : this.http.put<{ data: T }>(url, body);
    return req.pipe(map(r => r.data));
  }

  servicios() { return this.get<any[]>('servicios'); }

  internacion(q?: Record<string, unknown>) { return this.get<any[]>('internacion', q); }
  resumenInternacion(fecha?: string) { return this.get<any>('internacion/resumen', { fecha }); }
  registrarInternacion(d: unknown) { return this.send<any>('post', 'internacion', d); }
  actualizarInternacion(id: number, d: unknown) { return this.send<any>('patch', `internacion/${id}`, d); }
  registrarEgreso(id: number, d: unknown) { return this.send<any>('post', `internacion/${id}/egreso`, d); }

  emergencia(q?: Record<string, unknown>) { return this.get<any[]>('emergencia', q); }
  resumenEmergencia(fecha?: string) { return this.get<any>('emergencia/resumen', { fecha }); }
  registrarEmergencia(d: unknown) { return this.send<any>('post', 'emergencia', d); }
  actualizarEmergencia(id: number, d: unknown) { return this.send<any>('patch', `emergencia/${id}`, d); }

  informe(fecha: string) { return this.get<any>('informe-diario', { fecha }); }
  guardarFila(d: unknown) { return this.send<any>('put', 'informe-diario/fila', d); }
  cerrarInforme(d: unknown) { return this.send<any>('post', 'informe-diario/cerrar', d); }
  reabrirInforme(d: unknown) { return this.send<any>('post', 'informe-diario/reabrir', d); }
  columnas() { return this.get<any[]>('informe-diario/columnas'); }
  crearColumna(d: unknown) { return this.send<any>('post', 'informe-diario/columnas', d); }
  actualizarColumna(id: number, d: unknown) { return this.send<any>('patch', `informe-diario/columnas/${id}`, d); }
  validarColumnas() { return this.send<any>('post', 'informe-diario/columnas/validar', {}); }
}
