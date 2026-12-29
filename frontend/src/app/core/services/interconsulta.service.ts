import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Interconsulta, ReferenciaInterconsulta } from '../models/clinico.model';

/**
 * Cachea interconsultas desde el backend y mantiene la caché local sincronizada
 * tras crear o gestionar (aceptar/rechazar/resolver) una interconsulta.
 */
@Injectable({ providedIn: 'root' })
export class InterconsultaService {
  private readonly _interconsultas = new BehaviorSubject<Interconsulta[]>([]);
  readonly interconsultas$: Observable<Interconsulta[]> = this._interconsultas.asObservable();
  private cargado = false;

  constructor(private http: HttpClient) {}

  private asegurarCargado(): Observable<Interconsulta[]> {
    if (this.cargado) return this.interconsultas$;
    this.cargado = true;
    this.http.get<{ data: Interconsulta[] }>(`${environment.apiUrl}/interconsultas`).pipe(
      tap(({ data }) => this._interconsultas.next(data)),
      catchError(err => {
        this.cargado = false;
        throw err;
      })
    ).subscribe({ error: () => {} });
    return this.interconsultas$;
  }

  listarInterconsultas(): Observable<Interconsulta[]> {
    return this.asegurarCargado();
  }

  listarReferencias(personaId: number, especialidadIds: number[]): Observable<ReferenciaInterconsulta[]> {
    const params = new HttpParams()
      .set('personaId', String(personaId))
      .set('especialidadIds', especialidadIds.join(','));
    return this.http.get<{ data: ReferenciaInterconsulta[] }>(`${environment.apiUrl}/interconsultas/referencias`, { params })
      .pipe(map(({ data }) => data));
  }

  /** Fuerza recarga desde backend (útil cuando otra vista emite un Form. DM-11 o transferencia). */
  recargarInterconsultas(): Observable<Interconsulta[]> {
    this.cargado = true;
    return this.http.get<{ data: Interconsulta[] }>(`${environment.apiUrl}/interconsultas`).pipe(
      map(({ data }) => data),
      tap(data => this._interconsultas.next(data)),
      catchError(err => {
        this.cargado = false;
        throw err;
      })
    );
  }

  descargarHojaDerivacionPdf(interconsultaId: number): Observable<HttpResponse<Blob>> {
    return this.http.post(
      `${environment.apiUrl}/interconsultas/${interconsultaId}/documentos/derivacion`,
      {},
      { observe: 'response', responseType: 'blob' }
    );
  }

  crear(datos: Omit<Interconsulta, 'itc_id' | 'itc_estado' | 'itc_fecha_solicitud'>): Observable<Interconsulta> {
    return this.http.post<{ data: Interconsulta }>(`${environment.apiUrl}/interconsultas`, datos).pipe(
      map(({ data }) => data),
      tap(nueva => this._interconsultas.next([nueva, ...this._interconsultas.value]))
    );
  }

  /** Aplica la gestión del especialista: cambia el estado y registra su nota (o el motivo de rechazo). */
  actualizarGestion(id: number, estado: Interconsulta['itc_estado'], respuesta: string): Observable<Interconsulta> {
    return this.http.patch<{ data: Interconsulta }>(`${environment.apiUrl}/interconsultas/${id}/gestion`, { estado, respuesta }).pipe(
      map(({ data }) => data),
      tap(actualizada => this._interconsultas.next(
        this._interconsultas.value.map(i => i.itc_id === id ? actualizada : i)
      ))
    );
  }
}
