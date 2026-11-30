import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface EventoDicom {
  evd_id: number;
  evd_study_instance_uid: string | null;
  evd_sop_instance_uid: string | null;
  evd_estado: 'recibido' | 'rechazado';
  evd_emparejado: boolean;
  evd_motivo: string | null;
  evd_creado_en: string;
}

/** Bitácora de intentos STOW-RS (estudios DICOM recibidos o rechazados). */
@Injectable({ providedIn: 'root' })
export class DicomService {
  constructor(private http: HttpClient) {}

  listarEventos(): Observable<EventoDicom[]> {
    return this.http.get<{ data: EventoDicom[] }>('/dicomweb/eventos')
      .pipe(map(({ data }) => data));
  }
}
