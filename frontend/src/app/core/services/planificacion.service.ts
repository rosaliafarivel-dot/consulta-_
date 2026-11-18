import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, ReplaySubject } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { PlanificacionMedica, DisponibilidadPlanificacion } from '../models/reserva.model';

export interface DatosPlanificacion {
  establecimientoId: number;
  especialidadId: number;
  consultorioId: number;
  medicoId: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  duracionCitaMinutos: number;
  cuposPresenciales: number;
  cuposVirtuales: number;
}

@Injectable({ providedIn: 'root' })
export class PlanificacionService {

  /** Caché en memoria de los bloques planificados, refrescada tras cada mutación. */
  private _planificaciones$: ReplaySubject<PlanificacionMedica[]> | null = null;

  constructor(private http: HttpClient) {}

  listarPlanificaciones(): Observable<PlanificacionMedica[]> {
    if (!this._planificaciones$) {
      this._planificaciones$ = new ReplaySubject<PlanificacionMedica[]>(1);
      this.refrescar();
    }
    return this._planificaciones$.asObservable();
  }

  private refrescar(): void {
    this.consultarPlanificaciones().subscribe({
      error: () => (this._planificaciones$ = null)
    });
  }

  consultarPlanificaciones(): Observable<PlanificacionMedica[]> {
    return this.http.get<{ data: PlanificacionMedica[] }>(`${environment.apiUrl}/planificaciones`).pipe(
      map(({ data }) => data),
      tap(data => this._planificaciones$?.next(data))
    );
  }

  crear(datos: DatosPlanificacion): Observable<PlanificacionMedica> {
    return this.http.post<{ data: PlanificacionMedica }>(`${environment.apiUrl}/planificaciones`, datos).pipe(
      map(({ data }) => data),
      tap(() => this._planificaciones$ && this.refrescar())
    );
  }

  actualizar(id: number, datos: Partial<DatosPlanificacion>): Observable<PlanificacionMedica> {
    return this.http.put<{ data: PlanificacionMedica }>(`${environment.apiUrl}/planificaciones/${id}`, datos).pipe(
      map(({ data }) => data),
      tap(() => this._planificaciones$ && this.refrescar())
    );
  }

  cambiarEstado(id: number, estado: 'activo' | 'suspendido'): Observable<PlanificacionMedica> {
    return this.http.patch<{ data: PlanificacionMedica }>(`${environment.apiUrl}/planificaciones/${id}/estado`, { estado }).pipe(
      map(({ data }) => data),
      tap(() => this._planificaciones$ && this.refrescar())
    );
  }

  /** Disponibilidad real (bloques activos + horas/cupos calculados) para "Nueva Reserva". */
  disponibilidad(especialidadId: number, medicoId?: number): Observable<DisponibilidadPlanificacion[]> {
    let url = `${environment.apiUrl}/planificaciones/disponibilidad?especialidadId=${especialidadId}`;
    if (medicoId) url += `&medicoId=${medicoId}`;
    return this.http.get<{ data: DisponibilidadPlanificacion[] }>(url).pipe(map(({ data }) => data));
  }

  /** Disponibilidad de todas las especialidades para una fecha específica (vista "Disponibilidad por fecha"). */
  disponibilidadPorFecha(fecha: string): Observable<DisponibilidadPlanificacion[]> {
    const url = `${environment.apiUrl}/planificaciones/disponibilidad?fecha=${fecha}`;
    return this.http.get<{ data: DisponibilidadPlanificacion[] }>(url).pipe(map(({ data }) => data));
  }
}
