import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface ConfiguracionInteroperabilidad {
  cfi_hl7_habilitado: boolean;
  cfi_hl7_host: string | null;
  cfi_hl7_puerto: number | null;
  cfi_hl7_timeout_ms: number;
  cfi_dicom_habilitado: boolean;
  cfi_dicom_ae_title_local: string | null;
  cfi_actualizado_en: string;
}

export interface MensajeHl7 {
  hl7_id: number;
  hl7_tipo: string;
  hl7_entidad_tipo: string;
  hl7_entidad_id: number;
  hl7_contenido: string;
  hl7_estado: 'pendiente' | 'enviado' | 'fallido';
  hl7_intentos: number;
  hl7_ultimo_error: string | null;
  hl7_enviado_en: string | null;
  hl7_creado_en: string;
}

/** Configuración del transporte MLLP saliente de HL7 y su bitácora de mensajes. */
@Injectable({ providedIn: 'root' })
export class Hl7Service {
  constructor(private http: HttpClient) {}

  obtenerConfiguracion(): Observable<ConfiguracionInteroperabilidad> {
    return this.http.get<{ data: ConfiguracionInteroperabilidad }>(`${environment.apiUrl}/hl7/configuracion`)
      .pipe(map(({ data }) => data));
  }

  actualizarConfiguracion(datos: {
    hl7Habilitado: boolean; hl7Host: string | null; hl7Puerto: number | null; hl7TimeoutMs: number;
    dicomHabilitado: boolean; dicomAeTitleLocal: string | null;
  }): Observable<ConfiguracionInteroperabilidad> {
    return this.http.put<{ data: ConfiguracionInteroperabilidad }>(`${environment.apiUrl}/hl7/configuracion`, datos)
      .pipe(map(({ data }) => data));
  }

  listarMensajes(): Observable<MensajeHl7[]> {
    return this.http.get<{ data: MensajeHl7[] }>(`${environment.apiUrl}/hl7/mensajes`)
      .pipe(map(({ data }) => data));
  }

  reenviarMensaje(id: number): Observable<MensajeHl7> {
    return this.http.post<{ data: MensajeHl7 }>(`${environment.apiUrl}/hl7/mensajes/${id}/reenviar`, {})
      .pipe(map(({ data }) => data));
  }
}
