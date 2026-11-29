import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Quirofano } from '../models/quirurgico.model';

export interface CirugiaProgram {
  id: number; paciente: string; ci: string; quirofano: string;
  cirujano: string; procedimiento: string; diagnostico: string;
  fecha: string; hora: string; tipo: string;
  estado: 'programada' | 'en_proceso' | 'completada' | 'cancelada';
  eliminado: boolean;
  notaHallazgos?: string | null;
  notaTecnica?: string | null;
  notaIncidentes?: string | null;
  notaAnestesia?: string | null;
  notaDuracionMin?: number | null;
  notaRegistrada?: boolean;
}

export interface NotaOperatoria {
  hallazgos: string; tecnica: string; incidentes: string;
  anestesia: string; duracionReal: number | string;
}

export interface ChecklistPreop {
  id: number; paciente: string; ci: string; cirugia: string; fecha: string;
  items: { descripcion: string; completado: boolean }[];
}

export interface PacientePostop {
  id: number; paciente: string; ci: string; procedimiento: string;
  cirujano: string; horaFin: string; sala: string;
  estado: 'recuperacion' | 'estable' | 'alta_post'; horasPostop: number;
  pa: string; spo2: number; fc: number;
}

@Injectable({ providedIn: 'root' })
export class QuirurgicoService {
  constructor(private http: HttpClient) {}

  listarQuirofanos(): Observable<Quirofano[]> {
    return this.http.get<{ data: Quirofano[] }>(`${environment.apiUrl}/quirurgico/quirofanos`).pipe(
      map(({ data }) => data)
    );
  }

  crearQuirofano(datos: { nombre: string; tipoCirugia: string; estado: string; activo: boolean }): Observable<Quirofano> {
    return this.http.post<{ data: Quirofano }>(`${environment.apiUrl}/quirurgico/quirofanos`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarQuirofano(id: number, datos: { nombre?: string; tipoCirugia?: string; estado?: string; activo?: boolean }): Observable<Quirofano> {
    return this.http.patch<{ data: Quirofano }>(`${environment.apiUrl}/quirurgico/quirofanos/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  eliminarQuirofano(id: number): Observable<Quirofano> {
    return this.http.delete<{ data: Quirofano }>(`${environment.apiUrl}/quirurgico/quirofanos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  listarProgramacion(): Observable<CirugiaProgram[]> {
    return this.http.get<{ data: CirugiaProgram[] }>(`${environment.apiUrl}/quirurgico/programacion`).pipe(
      map(({ data }) => data)
    );
  }

  crearCirugia(datos: {
    paciente: string; ci: string; quirofano: string; cirujano: string;
    procedimiento: string; diagnostico: string; fecha: string; hora: string; tipo: string;
  }): Observable<CirugiaProgram> {
    return this.http.post<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarCirugia(id: number, datos: {
    paciente: string; ci: string; quirofano: string; cirujano: string;
    procedimiento: string; diagnostico: string; fecha: string; hora: string; tipo: string;
    estado?: CirugiaProgram['estado'];
  }): Observable<CirugiaProgram> {
    return this.http.put<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  eliminarCirugia(id: number): Observable<CirugiaProgram> {
    return this.http.delete<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  listarPreoperatorio(): Observable<ChecklistPreop[]> {
    return this.http.get<{ data: ChecklistPreop[] }>(`${environment.apiUrl}/quirurgico/preoperatorio`).pipe(
      map(({ data }) => data)
    );
  }

  actualizarItemPreop(id: number, indice: number, completado: boolean): Observable<ChecklistPreop> {
    return this.http.patch<{ data: ChecklistPreop }>(`${environment.apiUrl}/quirurgico/preoperatorio/${id}/items/${indice}`, { completado }).pipe(
      map(({ data }) => data)
    );
  }

  listarPostoperatorio(): Observable<PacientePostop[]> {
    return this.http.get<{ data: PacientePostop[] }>(`${environment.apiUrl}/quirurgico/postoperatorio`).pipe(
      map(({ data }) => data)
    );
  }

  darAltaPostoperatorio(id: number): Observable<PacientePostop> {
    return this.http.patch<{ data: PacientePostop }>(`${environment.apiUrl}/quirurgico/postoperatorio/${id}/alta`, {}).pipe(
      map(({ data }) => data)
    );
  }

  iniciarCirugia(id: number): Observable<CirugiaProgram> {
    return this.http.patch<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}/iniciar`, {}).pipe(
      map(({ data }) => data)
    );
  }

  finalizarCirugia(id: number, datos: { sala?: string; horaFin?: string }): Observable<CirugiaProgram> {
    return this.http.patch<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}/finalizar`, datos).pipe(
      map(({ data }) => data)
    );
  }

  cancelarCirugia(id: number): Observable<CirugiaProgram> {
    return this.http.patch<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}/cancelar`, {}).pipe(
      map(({ data }) => data)
    );
  }

  registrarNotaOperatoria(id: number, datos: NotaOperatoria): Observable<CirugiaProgram> {
    return this.http.patch<{ data: CirugiaProgram }>(`${environment.apiUrl}/quirurgico/programacion/${id}/nota-operatoria`, datos).pipe(
      map(({ data }) => data)
    );
  }
}
