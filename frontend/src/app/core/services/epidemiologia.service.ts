import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { EnfermedadNotificable, NotificacionEpidemiologica } from '../models/epidemiologia.model';

@Injectable({ providedIn: 'root' })
export class EpidemiologiaService {

  constructor(private http: HttpClient) {}

  listarCatalogo(): Observable<EnfermedadNotificable[]> {
    return this.http.get<{ data: EnfermedadNotificable[] }>(`${environment.apiUrl}/epidemiologia/catalogo`).pipe(
      map(({ data }) => data)
    );
  }

  crearEnfermedad(datos: { codigoCie10: string; nombre: string; tipoNotificacion: string }): Observable<EnfermedadNotificable> {
    return this.http.post<{ data: EnfermedadNotificable }>(`${environment.apiUrl}/epidemiologia/catalogo`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEnfermedad(id: number, datos: Partial<{ codigoCie10: string; nombre: string; tipoNotificacion: string; activo: boolean }>): Observable<EnfermedadNotificable> {
    return this.http.put<{ data: EnfermedadNotificable }>(`${environment.apiUrl}/epidemiologia/catalogo/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  listarNotificaciones(ci?: string, estado?: string): Observable<NotificacionEpidemiologica[]> {
    let params = new HttpParams();
    if (ci) params = params.set('ci', ci);
    if (estado) params = params.set('estado', estado);
    return this.http.get<{ data: NotificacionEpidemiologica[] }>(`${environment.apiUrl}/epidemiologia/notificaciones`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  crearNotificacion(datos: {
    aseguradoId?: number | null;
    ci: string;
    paciente: string;
    enfermedadId: number;
    fechaDiagnostico: string;
    establecimientoId?: number | null;
    medicoId?: number | null;
    origenTipo?: string | null;
    origenId?: number | null;
    observaciones?: string | null;
  }): Observable<NotificacionEpidemiologica> {
    return this.http.post<{ data: NotificacionEpidemiologica }>(`${environment.apiUrl}/epidemiologia/notificaciones`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEstadoNotificacion(id: number, estado: string): Observable<NotificacionEpidemiologica> {
    return this.http.patch<{ data: NotificacionEpidemiologica }>(`${environment.apiUrl}/epidemiologia/notificaciones/${id}/estado`, { estado }).pipe(
      map(({ data }) => data)
    );
  }
}
