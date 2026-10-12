import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** API de turnos, rol mensual y rotación del personal de enfermería (independiente de RRHH). */
@Injectable({ providedIn: 'root' })
export class GestionTurnosService {
  private readonly url = `${environment.apiUrl}/enfermeria/gestion`;
  constructor(private http: HttpClient) {}
  private params(q?: Record<string, unknown>): HttpParams {
    let p = new HttpParams();
    Object.entries(q || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v)); });
    return p;
  }
  private get<T>(path: string, q?: Record<string, unknown>): Observable<T> { return this.http.get<{ data: T }>(`${this.url}/${path}`, { params: this.params(q) }).pipe(map(r => r.data)); }
  private send<T>(method: 'post' | 'patch' | 'delete', path: string, body?: unknown): Observable<T> {
    const url = `${this.url}/${path}`;
    const req = method === 'post' ? this.http.post<{ data: T }>(url, body)
      : method === 'patch' ? this.http.patch<{ data: T }>(url, body)
      : this.http.delete<{ data: T }>(url);
    return req.pipe(map(r => r.data));
  }

  catalogos() { return this.get<any>('catalogos'); }
  actualizarGrupo(id: number, d: unknown) { return this.send<any>('patch', `grupos/${id}`, d); }

  personal(q?: Record<string, unknown>) { return this.get<any[]>('personal', q); }
  crearPersonal(d: unknown) { return this.send<any>('post', 'personal', d); }
  actualizarPersonal(id: number, d: unknown) { return this.send<any>('patch', `personal/${id}`, d); }
  darBaja(id: number, d: unknown) { return this.send<any>('post', `personal/${id}/baja`, d); }

  puestos(q?: Record<string, unknown>) { return this.get<any[]>('puestos', q); }
  crearPuesto(d: unknown) { return this.send<any>('post', 'puestos', d); }
  cerrarPuesto(id: number) { return this.send<any>('delete', `puestos/${id}`); }
  rotaciones(q?: Record<string, unknown>) { return this.get<any[]>('rotaciones', q); }
  rotar(d: unknown) { return this.send<any>('post', 'rotaciones', d); }

  novedades(q?: Record<string, unknown>) { return this.get<any[]>('novedades', q); }
  crearNovedad(d: unknown) { return this.send<any>('post', 'novedades', d); }
  eliminarNovedad(id: number) { return this.send<any>('delete', `novedades/${id}`); }

  permutas(q?: Record<string, unknown>) { return this.get<any[]>('permutas', q); }
  solicitarPermuta(d: unknown) { return this.send<any>('post', 'permutas', d); }
  resolverPermuta(id: number, d: unknown) { return this.send<any>('post', `permutas/${id}/resolver`, d); }
  importar(filas: unknown[]) { return this.send<any>('post', 'importar', { filas }); }

  rol(anio: number, mes: number) { return this.get<any>(`rol/${anio}/${mes}`); }
  generarRol(d: unknown) { return this.send<any>('post', 'rol/generar', d); }
  estadoRol(id: number, d: unknown) { return this.send<any>('patch', `rol/${id}/estado`, d); }
  editarTurno(id: number, d: unknown) { return this.send<any>('patch', `rol-turnos/${id}`, d); }
  reemplazos(id: number) { return this.get<any[]>(`rol-turnos/${id}/reemplazos`); }

  informe(tipo: 'turnos' | 'cobertura' | 'horas' | 'rotacion', q: Record<string, unknown>) { return this.get<any>(`informes-turnos/${tipo}`, q); }
}
