import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Establecimiento } from '../models/medico.model';

/**
 * Establecimientos de salud. Lectura y escritura reales contra el backend
 * (tabla `establecimientos`) — antes crear/actualizar solo mutaban el
 * BehaviorSubject en memoria; era el único bloqueo real para dar de alta un
 * nuevo centro de salud en todo el sistema (decenas de módulos dependen de
 * un establecimientoId válido).
 */
@Injectable({ providedIn: 'root' })
export class EstablecimientoService {
  private readonly _establecimientos = new BehaviorSubject<Establecimiento[]>([]);
  readonly establecimientos$: Observable<Establecimiento[]> = this._establecimientos.asObservable();
  private cargado = false;

  constructor(private http: HttpClient) {}

  private asegurarCargado(): Observable<Establecimiento[]> {
    if (this.cargado) return this.establecimientos$;
    this.cargado = true;
    this.http.get<{ data: Establecimiento[] }>(`${environment.apiUrl}/establecimientos`).pipe(
      tap(({ data }) => this._establecimientos.next(data)),
      // Si la petición falla, no dejamos la caché atascada en vacío para siempre:
      // permitimos que la próxima llamada a listarEstablecimientos() reintente.
      catchError(err => {
        this.cargado = false;
        throw err;
      })
    ).subscribe({ error: () => {} });
    return this.establecimientos$;
  }

  listarEstablecimientos(): Observable<Establecimiento[]> {
    return this.asegurarCargado();
  }

  listarEstablecimientosParaLogin(): Observable<Establecimiento[]> {
    return this.http.get<{ data: Establecimiento[] }>(`${environment.apiUrl}/establecimientos`, {
      params: { paraLogin: 'true' }
    }).pipe(map(({ data }) => data));
  }

  crearEstablecimiento(datos: Omit<Establecimiento, 'stb_id'>): Observable<Establecimiento> {
    return this.http.post<{ data: Establecimiento }>(`${environment.apiUrl}/establecimientos`, datos).pipe(
      tap(({ data }) => this._establecimientos.next([...this._establecimientos.value, data])),
      map(({ data }) => data)
    );
  }

  actualizarEstablecimiento(id: number, datos: Partial<Establecimiento>): Observable<Establecimiento> {
    return this.http.put<{ data: Establecimiento }>(`${environment.apiUrl}/establecimientos/${id}`, datos).pipe(
      tap(({ data }) => this._establecimientos.next(this._establecimientos.value.map(e => e.stb_id === id ? data : e))),
      map(({ data }) => data)
    );
  }
}
