import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Prescripcion } from '../models/farmacia.model';

/**
 * Cachea prescripciones desde el backend y mantiene la caché local sincronizada
 * tras emitir o dispensar una prescripción.
 */
@Injectable({ providedIn: 'root' })
export class PrescripcionService {
  private readonly _prescripciones = new BehaviorSubject<Prescripcion[]>([]);
  readonly prescripciones$: Observable<Prescripcion[]> = this._prescripciones.asObservable();
  private cargado = false;

  constructor(private http: HttpClient) {}

  private asegurarCargado(): Observable<Prescripcion[]> {
    if (this.cargado) return this.prescripciones$;
    this.cargado = true;
    this.http.get<{ data: Prescripcion[] }>(`${environment.apiUrl}/prescripciones`).pipe(
      tap(({ data }) => this._prescripciones.next(data)),
      catchError(err => {
        this.cargado = false;
        throw err;
      })
    ).subscribe({ error: () => {} });
    return this.prescripciones$;
  }

  listarPrescripciones(): Observable<Prescripcion[]> {
    return this.asegurarCargado();
  }

  /** Consulta puntual por HTTP (completa al responder, apta para forkJoin en bandeja e historial). */
  consultarPrescripciones(
    filtros?: number | { pacienteId?: number; reservaId?: number; reservaIds?: number[] }
  ): Observable<Prescripcion[]> {
    const params: Record<string, string> = {};
    if (typeof filtros === 'number') {
      params['pacienteId'] = String(filtros);
    } else if (filtros) {
      if (filtros.pacienteId) params['pacienteId'] = String(filtros.pacienteId);
      if (filtros.reservaId) params['reservaId'] = String(filtros.reservaId);
      if (filtros.reservaIds?.length) params['reservaIds'] = filtros.reservaIds.join(',');
    }
    return this.http.get<{ data: Prescripcion[] }>(`${environment.apiUrl}/prescripciones`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  buscarPorCodigo(codigo: string): Observable<Prescripcion | null> {
    return this.http.get<{ data: Prescripcion | null }>(`${environment.apiUrl}/prescripciones/codigo/${codigo.trim().toUpperCase()}`).pipe(
      map(({ data }) => data)
    );
  }

  emitirPrescripcion(datos: Omit<Prescripcion, 'prs_id' | 'prs_codigo' | 'prs_estado'>): Observable<Prescripcion> {
    return this.http.post<{ data: Prescripcion }>(`${environment.apiUrl}/prescripciones`, datos).pipe(
      map(({ data }) => data),
      tap(nueva => this._prescripciones.next([...this._prescripciones.value, nueva]))
    );
  }

  marcarDispensada(id: number): Observable<Prescripcion> {
    return this.http.patch<{ data: Prescripcion }>(`${environment.apiUrl}/prescripciones/${id}/dispensar`, {}).pipe(
      map(({ data }) => data),
      tap(actualizada => this._prescripciones.next(
        this._prescripciones.value.map(p => p.prs_id === id ? actualizada : p)
      ))
    );
  }
}
