import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ConsultaOdontologica, EstadoPiezaDental, PiezaOdontograma } from '../models/odontologia.model';

@Injectable({ providedIn: 'root' })
export class OdontologiaService {

  constructor(private http: HttpClient) {}

  listarConsultas(ci?: string, personaId?: number): Observable<ConsultaOdontologica[]> {
    const params: Record<string, string> | undefined = personaId !== undefined ? { personaId: String(personaId) } : ci ? { ci } : undefined;
    return this.http.get<{ data: ConsultaOdontologica[] }>(`${environment.apiUrl}/odontologia/consultas`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  crearConsulta(datos: {
    personaId?: number | null;
    ci: string;
    paciente: string;
    odontologoId?: number | null;
    motivo: string;
    diagnostico: string;
    odontograma?: PiezaOdontograma[];
    /** Atención de la que surge, cuando viene del worklist de consulta externa. */
    reservaId?: number | null;
    /** Nota clínica que acompaña, para no duplicar el registro. */
    notaConsultaId?: number | null;
  }): Observable<ConsultaOdontologica> {
    return this.http.post<{ data: ConsultaOdontologica }>(`${environment.apiUrl}/odontologia/consultas`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarOdontograma(id: number, pieza: number, estado: EstadoPiezaDental): Observable<ConsultaOdontologica> {
    return this.http.patch<{ data: ConsultaOdontologica }>(`${environment.apiUrl}/odontologia/consultas/${id}/odontograma`, { pieza, estado }).pipe(
      map(({ data }) => data)
    );
  }

  actualizarConsulta(id: number, datos: { procedimientosRealizados?: string; diagnostico?: string }): Observable<ConsultaOdontologica> {
    return this.http.patch<{ data: ConsultaOdontologica }>(`${environment.apiUrl}/odontologia/consultas/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }
}
