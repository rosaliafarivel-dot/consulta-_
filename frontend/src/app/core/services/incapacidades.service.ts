import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface Incapacidad { id: number; numeroCertificado: string; estado: string; fechaInicio: string; fechaFin: string; cantidadDias: number; asegurado?: { nombreCompleto: string; documento?: string | null; matricula?: string | null } | null; empresa?: { razonSocial: string } | null; contingencia?: { nombre: string } | null; accionesPosibles: string[]; }
export interface CatalogoIncapacidad { contingencias: Array<{ id: number; codigo: string; nombre: string }>; medicos: Array<{ id: number; nombre: string; apellidoPaterno: string; apellidoMaterno: string }>; empresas: Array<{ id: number; razonSocial: string }>; }

@Injectable({ providedIn: 'root' })
export class IncapacidadesService {
  private readonly base = `${environment.apiUrl}/incapacidades`;
  constructor(private http: HttpClient) {}
  listar(): Observable<Incapacidad[]> { return this.http.get<{ data: Incapacidad[] }>(this.base).pipe(map(r => r.data)); }
  catalogo(): Observable<CatalogoIncapacidad> { return this.http.get<{ data: CatalogoIncapacidad }>(`${this.base}/catalogo`).pipe(map(r => r.data)); }
  crear(datos: Record<string, unknown>): Observable<Incapacidad> { return this.http.post<{ data: Incapacidad }>(this.base, datos).pipe(map(r => r.data)); }
  accion(id: number, accion: string, observacion = ''): Observable<Incapacidad> { return this.http.post<{ data: Incapacidad }>(`${this.base}/${id}/${accion}`, { observacion }).pipe(map(r => r.data)); }
}
