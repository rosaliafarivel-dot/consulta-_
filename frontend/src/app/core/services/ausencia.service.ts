import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, ReplaySubject } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Ausencia } from '../models/ausencia.model';

@Injectable({ providedIn: 'root' })
export class AusenciaService {

  /** Caché en memoria de las ausencias, cargada desde el backend y refrescada tras cada mutación. */
  private _ausencias$: ReplaySubject<Ausencia[]> | null = null;

  constructor(private http: HttpClient) {}

  listarAusencias(): Observable<Ausencia[]> {
    if (!this._ausencias$) {
      this._ausencias$ = new ReplaySubject<Ausencia[]>(1);
      this.refrescar();
    }
    return this._ausencias$.asObservable();
  }

  private refrescar(): void {
    this.consultarAusencias().subscribe({
      // Si falla, no dejamos la caché atascada: la próxima llamada a listarAusencias() reintenta.
      error: () => (this._ausencias$ = null)
    });
  }

  consultarAusencias(): Observable<Ausencia[]> {
    return this.http.get<{ data: Ausencia[] }>(`${environment.apiUrl}/ausencias`).pipe(
      map(({ data }) => data),
      tap(data => this._ausencias$?.next(data))
    );
  }

  ausenciasPorMedico(medicoId: number): Observable<Ausencia[]> {
    return this.listarAusencias().pipe(
      map(lista => lista.filter(a => a.aus_medico_id === medicoId))
    );
  }

  /** Requiere haber llamado listarAusencias() antes (p.ej. desde el ngOnInit de la página). */
  crear(datos: Omit<Ausencia, 'aus_id'>): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/ausencias`, datos).pipe(
      map(() => undefined),
      tap(() => this._ausencias$ && this.refrescar())
    );
  }

  /** Requiere haber llamado listarAusencias() antes. */
  actualizar(ausenciaId: number, datos: Partial<Omit<Ausencia, 'aus_id'>>): Observable<void> {
    return this.http.put<void>(`${environment.apiUrl}/ausencias/${ausenciaId}`, datos).pipe(
      map(() => undefined),
      tap(() => this._ausencias$ && this.refrescar())
    );
  }

  /** Requiere haber llamado listarAusencias() antes. */
  eliminar(ausenciaId: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/ausencias/${ausenciaId}`).pipe(
      map(() => undefined),
      tap(() => this._ausencias$ && this.refrescar())
    );
  }
}
