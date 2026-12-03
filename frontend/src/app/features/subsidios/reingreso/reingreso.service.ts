import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { Pagina } from '../../../core/models/persona.model';

export interface RegistroReingreso {
  id: number;
  fechaReingreso: string;
  observacion: string | null;
  usuario: string;
  registradoEn: string;
}

export interface CertificadoReingreso {
  id: number;
  numeroCertificado: string;
  fechaInicio: string;
  fechaFin: string;
  afiliado: string;
  documento: string | null;
  matricula: string | null;
  empresa: string | null;
  reingreso: RegistroReingreso | null;
}

@Injectable({ providedIn: 'root' })
export class ReingresoService {
  private readonly base = `${environment.apiUrl}/incapacidades`;

  constructor(private http: HttpClient) {}

  listar(q: string, page: number, limit: number, registrados: boolean) {
    return this.http.get<{ data: Pagina<CertificadoReingreso> }>(`${this.base}/reingresos`, {
      params: { q, page, limit, registrados },
    }).pipe(map(respuesta => respuesta.data));
  }

  registrar(certificadoId: number, fechaReingreso: string, observacion: string) {
    return this.http.post<{ data: RegistroReingreso }>(`${this.base}/${certificadoId}/reingreso`, {
      fechaReingreso, observacion,
    }).pipe(map(respuesta => respuesta.data));
  }
}
