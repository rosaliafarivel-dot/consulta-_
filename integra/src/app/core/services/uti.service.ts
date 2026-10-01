import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface CamaUti {
  id: number; numero: string; sector: string;
  paciente: string | null; ci: string | null;
  diagnostico: string | null; medico: string | null;
  diasInternado: number; estado: 'disponible' | 'ocupada' | 'aislamiento' | 'mantenimiento';
  pa: string; spo2: number; fc: number; temp: number; fr: number;
  eliminado?: boolean;
}

export interface MonitoreoUti {
  id: number; paciente: string; cama: string; ci: string;
  pa: string; spo2: number; fc: number; temp: number; fr: number;
  vm: boolean; glasgow: number; diuresis: string;
  ultimaActualizacion: string;
  alertas: string[];
}

export interface EquipoUti {
  id: number; nombre: string; tipo: string; marca: string; cama: string | null;
  estado: 'operativo' | 'en_uso' | 'mantenimiento' | 'fuera_servicio';
  cantidad: number; numeroSerie: string;
  eliminado?: boolean;
}

@Injectable({ providedIn: 'root' })
export class UtiService {

  constructor(private http: HttpClient) {}

  listarCamas(): Observable<CamaUti[]> {
    return this.http.get<{ data: CamaUti[] }>(`${environment.apiUrl}/uti/camas`).pipe(
      map(({ data }) => data)
    );
  }

  crearCama(datos: { numero: string; sector: string; estado?: CamaUti['estado'] }): Observable<CamaUti> {
    return this.http.post<{ data: CamaUti }>(`${environment.apiUrl}/uti/camas`, datos).pipe(
      map(({ data }) => data)
    );
  }

  eliminarCama(id: number): Observable<CamaUti> {
    return this.http.delete<{ data: CamaUti }>(`${environment.apiUrl}/uti/camas/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  listarMonitoreo(): Observable<MonitoreoUti[]> {
    return this.http.get<{ data: MonitoreoUti[] }>(`${environment.apiUrl}/uti/monitoreo`).pipe(
      map(({ data }) => data)
    );
  }

  listarEquipos(): Observable<EquipoUti[]> {
    return this.http.get<{ data: EquipoUti[] }>(`${environment.apiUrl}/uti/equipos`).pipe(
      map(({ data }) => data)
    );
  }

  crearEquipo(datos: { nombre: string; tipo: string; marca: string; cama: string | null; estado: EquipoUti['estado']; cantidad: number; numeroSerie: string }): Observable<EquipoUti> {
    return this.http.post<{ data: EquipoUti }>(`${environment.apiUrl}/uti/equipos`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEquipo(id: number, datos: Partial<{ nombre: string; tipo: string; marca: string; cama: string | null; estado: EquipoUti['estado']; cantidad: number; numeroSerie: string }>): Observable<EquipoUti> {
    return this.http.patch<{ data: EquipoUti }>(`${environment.apiUrl}/uti/equipos/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  eliminarEquipo(id: number): Observable<EquipoUti> {
    return this.http.delete<{ data: EquipoUti }>(`${environment.apiUrl}/uti/equipos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  admitirPaciente(id: number, datos: { paciente: string; ci: string; diagnostico?: string; medico?: string }): Observable<CamaUti> {
    return this.http.patch<{ data: CamaUti }>(`${environment.apiUrl}/uti/camas/${id}/admitir`, datos).pipe(
      map(({ data }) => data)
    );
  }

  darDeAlta(id: number): Observable<CamaUti> {
    return this.http.patch<{ data: CamaUti }>(`${environment.apiUrl}/uti/camas/${id}/alta`, {}).pipe(
      map(({ data }) => data)
    );
  }

  /** Edición cosmética (número/sector) de una cama, separada de admitir/alta. */
  actualizarDatos(id: number, datos: { numero?: string; sector?: string }): Observable<CamaUti> {
    return this.http.patch<{ data: CamaUti }>(`${environment.apiUrl}/uti/camas/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }
}
