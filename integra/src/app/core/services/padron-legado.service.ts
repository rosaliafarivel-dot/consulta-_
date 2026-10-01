import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Pagina } from '../models/persona.model';
import {
  FilaRechazadaLegado, MotivoRechazoLegado, RastroLegado, ResumenPadronLegado,
} from '../models/padron-legado.model';

/** Padrón del sistema anterior: qué se importó y qué quedó pendiente de corregir. */
@Injectable({ providedIn: 'root' })
export class PadronLegadoService {

  private readonly base = `${environment.apiUrl}/padron-legado`;

  constructor(private http: HttpClient) {}

  resumen(): Observable<ResumenPadronLegado> {
    return this.http.get<{ data: ResumenPadronLegado }>(`${this.base}/resumen`).pipe(map(({ data }) => data));
  }

  rechazadas(opciones: { motivo?: MotivoRechazoLegado | ''; q?: string; page?: number; limit?: number } = {}):
    Observable<Pagina<FilaRechazadaLegado>> {
    let params = new HttpParams();
    Object.entries(opciones).forEach(([clave, valor]) => {
      if (valor !== undefined && valor !== null && valor !== '') params = params.set(clave, String(valor));
    });
    return this.http.get<{ data: Pagina<FilaRechazadaLegado> }>(`${this.base}/rechazadas`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  /** 404 si la persona no proviene del padrón anterior. */
  dePersona(personaId: number): Observable<RastroLegado> {
    return this.http.get<{ data: RastroLegado }>(`${this.base}/persona/${personaId}`).pipe(map(({ data }) => data));
  }
}
