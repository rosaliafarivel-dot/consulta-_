import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface EstudioLab {
  est_id: number;
  est_codigo: string;
  est_nombre: string;
  est_categoria: string;
  est_muestra: string;
  est_tiempo_horas: number;
  est_activo: boolean;
}

export interface SolicitudLab {
  id: number;
  paciente: string;
  ci: string;
  estudios: string[];
  medicoSolicitante: string;
  medicoId?: number | null;
  fecha: string;
  hora: string;
  estado: 'pendiente' | 'en_proceso' | 'completada' | 'cancelada';
  urgente: boolean;
}

export interface Muestra {
  id: number;
  solicitudId: number;
  paciente: string;
  ci: string;
  tipo: string;
  estudio: string;
  hora: string;
  estado: 'pendiente' | 'tomada' | 'rechazada';
}

export interface ResultadoLab {
  id: number;
  paciente: string;
  ci: string;
  estudio: string;
  fecha: string;
  valores: { parametro: string; valor: string; referencia: string; alerta: boolean }[];
  estado: 'pendiente' | 'parcial' | 'completo';
  medicoSolicitante: string;
  medicoId?: number | null;
}

@Injectable({ providedIn: 'root' })
export class LaboratorioService {

  private _solicitudes = new BehaviorSubject<SolicitudLab[]>([]);
  private solicitudesCargadas = false;

  constructor(private http: HttpClient) {}

  listarCatalogo(): Observable<EstudioLab[]> {
    return this.http.get<{ data: EstudioLab[] }>(`${environment.apiUrl}/laboratorio/catalogo`).pipe(
      map(({ data }) => data)
    );
  }

  listarSolicitudes(): Observable<SolicitudLab[]> {
    if (!this.solicitudesCargadas) {
      this.solicitudesCargadas = true;
      this.refrescarSolicitudes();
    }
    return this._solicitudes.asObservable();
  }

  private refrescarSolicitudes(): void {
    this.consultarSolicitudes().subscribe({
      next: data => this._solicitudes.next(data),
      error: () => (this.solicitudesCargadas = false)
    });
  }

  consultarSolicitudes(): Observable<SolicitudLab[]> {
    return this.http.get<{ data: SolicitudLab[] }>(`${environment.apiUrl}/laboratorio/solicitudes`).pipe(
      map(({ data }) => data)
    );
  }

  agregarSolicitud(s: Omit<SolicitudLab, 'id' | 'fecha' | 'hora' | 'estado'>): Observable<SolicitudLab> {
    return this.http.post<{ data: SolicitudLab }>(`${environment.apiUrl}/laboratorio/solicitudes`, s).pipe(
      tap(() => this.refrescarSolicitudes()),
      map(({ data }) => data)
    );
  }

  cancelarSolicitud(id: number): Observable<SolicitudLab> {
    return this.http.patch<{ data: SolicitudLab }>(`${environment.apiUrl}/laboratorio/solicitudes/${id}/cancelar`, {}).pipe(
      tap(() => this.refrescarSolicitudes()),
      map(({ data }) => data)
    );
  }

  listarMuestras(): Observable<Muestra[]> {
    return this.http.get<{ data: Muestra[] }>(`${environment.apiUrl}/laboratorio/muestras`).pipe(
      map(({ data }) => data)
    );
  }

  /** Registra la toma de la muestra; si es la última pendiente, la solicitud pasa a 'en_proceso'. */
  tomarMuestra(id: number): Observable<Muestra> {
    return this.http.patch<{ data: Muestra }>(`${environment.apiUrl}/laboratorio/muestras/${id}/tomar`, {}).pipe(
      map(({ data }) => data)
    );
  }

  rechazarMuestra(id: number, motivo?: string): Observable<Muestra> {
    return this.http.patch<{ data: Muestra }>(`${environment.apiUrl}/laboratorio/muestras/${id}/rechazar`, { motivo }).pipe(
      map(({ data }) => data)
    );
  }

  listarResultados(): Observable<ResultadoLab[]> {
    return this.http.get<{ data: ResultadoLab[] }>(`${environment.apiUrl}/laboratorio/resultados`).pipe(
      map(({ data }) => data)
    );
  }

  /** Registra el resultado de una solicitud ya en proceso (muestra tomada). */
  registrarResultado(solicitudId: number, valores: ResultadoLab['valores']): Observable<ResultadoLab> {
    return this.http.post<{ data: ResultadoLab }>(`${environment.apiUrl}/laboratorio/solicitudes/${solicitudId}/resultado`, { valores }).pipe(
      map(({ data }) => data)
    );
  }

  /** Valida (firma) el resultado y cierra la solicitud de laboratorio. */
  validarResultado(id: number): Observable<ResultadoLab> {
    return this.http.patch<{ data: ResultadoLab }>(`${environment.apiUrl}/laboratorio/resultados/${id}/validar`, {}).pipe(
      map(({ data }) => data)
    );
  }
}
