import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface EquipoImagen {
  eqp_id: number;
  eqp_nombre: string;
  eqp_tipo: string;
  eqp_marca: string;
  eqp_modelo: string;
  eqp_sala: string;
  eqp_estado: 'operativo' | 'mantenimiento' | 'fuera_servicio';
}

export interface SolicitudImagen {
  id: number;
  paciente: string;
  ci: string;
  estudio: string;
  tipo: string;
  medicoSolicitante: string;
  medicoId?: number | null;
  fecha: string;
  estado: 'pendiente' | 'programada' | 'realizada' | 'cancelada';
  urgente: boolean;
}

export interface ProgramacionImagen {
  id: number;
  paciente: string;
  ci: string;
  estudio: string;
  equipo: string;
  fecha: string;
  hora: string;
  estado: 'programada' | 'en_curso' | 'realizada' | 'cancelada';
}

export interface InformeImagen {
  id: number;
  paciente: string;
  ci: string;
  estudio: string;
  fecha: string;
  radiologo: string;
  hallazgos: string;
  conclusion: string;
  estado: 'borrador' | 'firmado';
}

@Injectable({ providedIn: 'root' })
export class ImagenologiaService {

  constructor(private http: HttpClient) {}

  listarEquipos(): Observable<EquipoImagen[]> {
    return this.http.get<{ data: EquipoImagen[] }>(`${environment.apiUrl}/imagenologia/equipos`).pipe(
      map(({ data }) => data)
    );
  }

  listarSolicitudes(): Observable<SolicitudImagen[]> {
    return this.http.get<{ data: SolicitudImagen[] }>(`${environment.apiUrl}/imagenologia/solicitudes`).pipe(
      map(({ data }) => data)
    );
  }

  /** Crea la solicitud real (antes el formulario solo la agregaba a un array en memoria). */
  crear(s: Omit<SolicitudImagen, 'id' | 'fecha' | 'estado'>): Observable<SolicitudImagen> {
    return this.http.post<{ data: SolicitudImagen }>(`${environment.apiUrl}/imagenologia/solicitudes`, s).pipe(
      map(({ data }) => data)
    );
  }

  cancelarSolicitud(id: number): Observable<SolicitudImagen> {
    return this.http.patch<{ data: SolicitudImagen }>(`${environment.apiUrl}/imagenologia/solicitudes/${id}/cancelar`, {}).pipe(
      map(({ data }) => data)
    );
  }

  listarProgramacion(): Observable<ProgramacionImagen[]> {
    return this.http.get<{ data: ProgramacionImagen[] }>(`${environment.apiUrl}/imagenologia/programacion`).pipe(
      map(({ data }) => data)
    );
  }

  /** Programa una solicitud pendiente en un equipo/fecha/hora; la solicitud pasa a 'programada'. */
  programar(solicitudId: number, datos: { equipo: string; fecha: string; hora: string }): Observable<ProgramacionImagen> {
    return this.http.post<{ data: ProgramacionImagen }>(`${environment.apiUrl}/imagenologia/solicitudes/${solicitudId}/programar`, datos).pipe(
      map(({ data }) => data)
    );
  }

  listarInformes(): Observable<InformeImagen[]> {
    return this.http.get<{ data: InformeImagen[] }>(`${environment.apiUrl}/imagenologia/informes`).pipe(
      map(({ data }) => data)
    );
  }

  /** Crea el informe (borrador) de una solicitud ya programada. */
  crearInforme(solicitudId: number, datos: { radiologo: string; hallazgos: string; conclusion: string }): Observable<InformeImagen> {
    return this.http.post<{ data: InformeImagen }>(`${environment.apiUrl}/imagenologia/solicitudes/${solicitudId}/informe`, datos).pipe(
      map(({ data }) => data)
    );
  }

  /** Firma el informe: cierra el informe, la programación y la solicitud original. */
  firmarInforme(id: number): Observable<InformeImagen> {
    return this.http.patch<{ data: InformeImagen }>(`${environment.apiUrl}/imagenologia/informes/${id}/firmar`, {}).pipe(
      map(({ data }) => data)
    );
  }
}
