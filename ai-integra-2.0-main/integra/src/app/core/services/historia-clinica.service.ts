import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { PadronService } from './padron.service';
import { Paciente } from '../models/persona.model';
import { NotaConsulta } from './clinico.service';
import { Diagnostico } from '../models/clinico.model';
import { Prescripcion } from '../models/farmacia.model';
import { ConsultaOdontologica } from '../models/odontologia.model';
import { AplicacionVacuna } from '../models/vacuna.model';
import { CasoSocial } from '../models/caso-social.model';
import { ResultadoLab } from './laboratorio.service';
import { InformeImagen } from './imagenologia.service';

export interface EncuentroClinico {
  tipo: 'internacion' | 'emergencia_observacion' | 'emergencia_triaje';
  origenId: number;
  fecha: string | null;
  detalle: string;
  estado: string;
}

/**
 * Una atención de consulta externa: la nota SOAP con sus signos vitales, más el
 * diagnóstico ya resuelto contra el catálogo CIE-10 por el servidor.
 */
export interface ConsultaHistoria extends NotaConsulta {
  id: number;
  fecha: string;
  diagnostico: Diagnostico | null;
}

export interface ResumenHistoria {
  numero_historia: string;
  asegurado: Paciente;
  ultima_consulta: string | null;
  internaciones_activas: number;
  prescripciones_vigentes: number;
  alergias: string[];
  encuentros: EncuentroClinico[];
  consultas: ConsultaHistoria[];
  diagnosticos: Diagnostico[];
  prescripciones: Prescripcion[];
  resultados_laboratorio: ResultadoLab[];
  informes_imagen: InformeImagen[];
  casos_sociales: CasoSocial[];
  vacunas_aplicadas: AplicacionVacuna[];
  consultas_odontologicas: ConsultaOdontologica[];
}

export interface EventoTrazabilidad {
  id: number; fecha: string; hora: string; usuario: string;
  tipo: 'acceso' | 'modificacion' | 'eliminacion' | 'exportacion' | 'error';
  accion: string; modulo: string; detalle: string;
  ip: string;
}

export interface ConsentimientoAcceso {
  cac_id: number;
  cac_persona_id: number;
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
    private padron: PadronService
  ) {}

  /** Búsqueda del padrón (titulares y beneficiarios) resuelta en el servidor. */
  buscarPaciente(termino: string): Observable<Paciente[]> {
    return this.padron.buscar(termino);
  }

  /** Resumen clínico real, agregado en el backend a partir de internación/emergencias/prescripciones/lab/imagen. */
  obtenerResumenHistoria(personaId: number): Observable<ResumenHistoria | null> {
    return this.http.get<{ data: ResumenHistoria }>(`${environment.apiUrl}/historia-clinica/resumen/${personaId}`).pipe(
      map(({ data }) => data)
    );
  }

  listarTrazabilidad(): Observable<EventoTrazabilidad[]> {
    return this.http.get<{ data: EventoTrazabilidad[] }>(`${environment.apiUrl}/historia-clinica/trazabilidad`).pipe(
      map(({ data }) => data)
    );
  }

  /** Crea la solicitud de autorización real (formaliza el flujo QR con un registro persistido). */
  crearConsentimiento(personaId: number, otorgadoPor: string, alcance: string): Observable<ConsentimientoAcceso> {
    return this.http.post<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos`, {
      personaId, otorgadoPor, alcance
    }).pipe(map(({ data }) => data));
  }

  obtenerConsentimiento(id: number): Observable<ConsentimientoAcceso> {
    return this.http.get<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  /** `ci` es la reconfirmación del documento del paciente que el operador verifica
   *  físicamente antes de otorgar el acceso — el backend valida que coincida. */
  otorgarConsentimiento(id: number, ci: string): Observable<ConsentimientoAcceso> {
    return this.http.patch<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}/otorgar`, { ci }).pipe(
      map(({ data }) => data)
    );
  }
}
