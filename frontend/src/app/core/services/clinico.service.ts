import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Diagnostico } from '../models/clinico.model';

interface Medicamento {
  mdm_id: number;
  mdm_codigo: string;
  mdm_nombre_comercial: string;
  mdm_principio_activo: string;
  mdm_concentracion: string;
  mdm_forma_farmaceutica: string;
  mdm_via_administracion: string;
  mdm_grupo_terapeutico: string;
  mdm_estado: string;
}

export { Medicamento };

/**
 * Nota de Consulta Externa: cubre tanto la nota SOAP (consulta.page.ts) como
 * los signos vitales (signos-vitales.page.ts) de una misma atención — cada
 * pantalla envía solo los campos que le corresponden.
 */
export interface NotaConsulta {
  pacienteId?: number | null;
  reservaId?: number | null;
  subjetivo?: string | null;
  objetivo?: string | null;
  analisis?: string | null;
  plan?: string | null;
  diagnosticoId?: number | null;
  diagnosticoTipo?: string | null;
  indicaciones?: string | null;
  peso?: number | null;
  talla?: number | null;
  imc?: number | null;
  /** Antropometría pediátrica; se grafica contra las tablas OMS. */
  perimetroCefalico?: number | null;
  temperatura?: number | null;
  presionArterial?: string | null;
  saturacion?: number | null;
  frecuenciaCardiaca?: number | null;
  frecuenciaRespiratoria?: number | null;
  observaciones?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ClinicoService {

  constructor(private http: HttpClient) {}

  listarDiagnosticos(): Observable<Diagnostico[]> {
    return this.http.get<{ data: Diagnostico[] }>(`${environment.apiUrl}/diagnosticos`).pipe(
      map(({ data }) => data.filter(d => d.dgn_activo))
    );
  }

  listarMedicamentos(): Observable<Medicamento[]> {
    return this.http.get<{ data: Medicamento[] }>(`${environment.apiUrl}/medicamentos`).pipe(
      map(({ data }) => data.filter(m => m.mdm_estado === 'activo'))
    );
  }

  /** Persiste una nota de consulta (SOAP y/o signos vitales) en el backend. */
  /** Historial de notas del paciente: de ahí sale la serie antropométrica. */
  listarNotasConsulta(filtros: { pacienteId?: number; reservaId?: number; reservaIds?: number[] }): Observable<(NotaConsulta & { id: number; fecha: string })[]> {
    const params: Record<string, string> = {};
    if (filtros.pacienteId) params['pacienteId'] = String(filtros.pacienteId);
    if (filtros.reservaId) params['reservaId'] = String(filtros.reservaId);
    if (filtros.reservaIds?.length) params['reservaIds'] = filtros.reservaIds.join(',');
    return this.http.get<{ data: (NotaConsulta & { id: number; fecha: string })[] }>(
      `${environment.apiUrl}/notas-consulta`, { params }
    ).pipe(map(({ data }) => data));
  }

  crearNotaConsulta(datos: NotaConsulta): Observable<NotaConsulta & { id: number; fecha: string }> {
    return this.http.post<{ data: NotaConsulta & { id: number; fecha: string } }>(
      `${environment.apiUrl}/notas-consulta`, datos
    ).pipe(map(({ data }) => data));
  }
}
