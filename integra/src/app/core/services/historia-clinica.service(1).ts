import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AseguradoService } from './asegurado.service';
import { Asegurado } from '../models/asegurado.model';

export interface EncuentroClinico {
  tipo: 'internacion' | 'emergencia_observacion' | 'emergencia_triaje';
  origenId: number;
  fecha: string | null;
  detalle: string;
  estado: string;
}

export interface ResumenHistoria {
  numero_historia: string;
  asegurado: Asegurado;
  ultima_consulta: string | null;
  internaciones_activas: number;
  prescripciones_vigentes: number;
  alergias: string[];
  encuentros: EncuentroClinico[];
  diagnosticos: any[];
  prescripciones: any[];
  resultados_laboratorio: any[];
  informes_imagen: any[];
  casos_sociales: any[];
}

export interface EventoTrazabilidad {
  id: number; fecha: string; hora: string; usuario: string;
  tipo: 'acceso' | 'modificacion' | 'eliminacion' | 'exportacion' | 'error';
  accion: string; modulo: string; detalle: string;
  ip: string;
}

export interface ConsentimientoAcceso {
  cac_id: number;
  cac_asegurado_id: number;
  cac_otorgado_por: string;
  cac_alcance: string;
  cac_expiracion: string;
  cac_estado: 'pendiente' | 'otorgado' | 'rechazado' | 'expirado';
  cac_creado_en: string;
}

@Injectable({ providedIn: 'root' })
export class HistoriaClinicaService {

  constructor(
    private http: HttpClient,
    private aseguradoService: AseguradoService
  ) {}

  buscarPaciente(termino: string): Observable<Asegurado[]> {
    return this.aseguradoService.listarAsegurados().pipe(
      map(lista => lista.filter(a =>
        a.sgr_ci.toLowerCase().includes(termino.toLowerCase()) ||
        a.sgr_nombre.toLowerCase().includes(termino.toLowerCase()) ||
        a.sgr_apellido_paterno.toLowerCase().includes(termino.toLowerCase())
      ))
    );
  }

  /** Resumen clínico real, agregado en el backend a partir de internación/emergencias/prescripciones/lab/imagen. */
  obtenerResumenHistoria(aseguradoId: number): Observable<ResumenHistoria | null> {
    return this.http.get<{ data: ResumenHistoria }>(`${environment.apiUrl}/historia-clinica/resumen/${aseguradoId}`).pipe(
      map(({ data }) => data)
    );
  }

  listarTrazabilidad(): Observable<EventoTrazabilidad[]> {
    return this.http.get<{ data: EventoTrazabilidad[] }>(`${environment.apiUrl}/historia-clinica/trazabilidad`).pipe(
      map(({ data }) => data)
    );
  }

  /** Crea la solicitud de autorización real (formaliza el flujo QR con un registro persistido). */
  crearConsentimiento(aseguradoId: number, otorgadoPor: string, alcance: string): Observable<ConsentimientoAcceso> {
    return this.http.post<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos`, {
      aseguradoId, otorgadoPor, alcance
    }).pipe(map(({ data }) => data));
  }

  obtenerConsentimiento(id: number): Observable<ConsentimientoAcceso> {
    return this.http.get<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  /** `ci` es la reconfirmación del CI del asegurado que el operador verifica físicamente
   *  antes de otorgar el acceso — el backend valida que coincida con el asegurado real. */
  otorgarConsentimiento(id: number, ci: string): Observable<ConsentimientoAcceso> {
    return this.http.patch<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}/otorgar`, { ci }).pipe(
      map(({ data }) => data)
    );
  }
}
