import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface ConsentimientoProcedimiento {
  cop_id: number;
  cop_asegurado_id: number | null;
  cop_ci: string;
  cop_paciente: string;
  cop_origen_tipo: 'cirugia' | 'procedimiento_invasivo';
  cop_origen_id: number;
  cop_procedimiento_descripcion: string;
  cop_riesgos_explicados: string | null;
  cop_medico_id: number | null;
  cop_ci_confirmacion: string | null;
  cop_estado: 'pendiente' | 'otorgado' | 'rechazado';
  cop_fecha_otorgado: string | null;
  cop_creado_en: string;
}

export interface NuevoConsentimientoProcedimiento {
  aseguradoId?: number | null;
  ci: string;
  paciente: string;
  origenTipo: 'cirugia' | 'procedimiento_invasivo';
  origenId: number;
  procedimientoDescripcion: string;
  riesgosExplicados?: string;
  medicoId?: number | null;
}

@Injectable({ providedIn: 'root' })
export class ConsentimientoProcedimientoService {

  constructor(private http: HttpClient) {}

  listarPorOrigen(origenTipo: string, origenId: number): Observable<ConsentimientoProcedimiento[]> {
    return this.http.get<{ data: ConsentimientoProcedimiento[] }>(`${environment.apiUrl}/consentimientos-procedimiento`, {
      params: { origenTipo, origenId: String(origenId) }
    }).pipe(map(({ data }) => data));
  }

  crearConsentimiento(datos: NuevoConsentimientoProcedimiento): Observable<ConsentimientoProcedimiento> {
    return this.http.post<{ data: ConsentimientoProcedimiento }>(`${environment.apiUrl}/consentimientos-procedimiento`, datos).pipe(
      map(({ data }) => data)
    );
  }

  /** `ciConfirmacion` es la reconfirmación del CI real del paciente que el operador
   *  verifica físicamente antes de otorgar — el backend valida que coincida. */
  otorgarConsentimiento(id: number, ciConfirmacion: string): Observable<ConsentimientoProcedimiento> {
    return this.http.patch<{ data: ConsentimientoProcedimiento }>(
      `${environment.apiUrl}/consentimientos-procedimiento/${id}/otorgar`, { ciConfirmacion }
    ).pipe(map(({ data }) => data));
  }

  rechazarConsentimiento(id: number): Observable<ConsentimientoProcedimiento> {
    return this.http.patch<{ data: ConsentimientoProcedimiento }>(
      `${environment.apiUrl}/consentimientos-procedimiento/${id}/rechazar`, {}
    ).pipe(map(({ data }) => data));
  }
}
