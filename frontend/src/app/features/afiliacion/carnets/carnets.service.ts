import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { Afiliacion, Paciente, Pagina, RelacionFamiliar } from '../../../core/models/persona.model';

export interface CarnetEncontrado {
  gestion: number;
  numero: number;
  titularPersonaId: number;
}

export interface ResultadoBusquedaCarnet extends Paciente {
  carnetEncontrado?: CarnetEncontrado;
}

export interface ConteosCarnet {
  titular: number;
  grupo: number;
  porPersona: Record<number, number>;
}

export interface NumeroEmisionCarnet {
  personaId: number;
  gestion: number;
  numero: number;
  emitidoEn: string;
}

export interface RegistroEmisionCarnet extends NumeroEmisionCarnet {
  nombreCompleto: string;
  matricula: string | null;
}

export interface FirmaRegionalCarnet {
  regional: string;
  jefeMedico: string;
  firmaDataUrl: string;
}

export interface BitacoraCarnets {
  gestion: number;
  gestiones: number[];
  pagina: number;
  total: number;
  totalPaginas: number;
  emisiones: (RegistroEmisionCarnet & { usuario: string | null })[];
}

export function formatearNumeroEmision(gestion: number, numero: number): string {
  return `${gestion}-${String(numero).padStart(6, '0')}`;
}

export interface KardexTitular {
  afiliaciones: Afiliacion[];
  relaciones: RelacionFamiliar[];
  bajas: { id: number; causal: string; estado: string; fechaHechoGenerador: string; cesantiaHasta: string | null }[];
  emisiones: RegistroEmisionCarnet[];
  totales: ConteosCarnet;
}

@Injectable({ providedIn: 'root' })
export class CarnetsService {
  private readonly base = `${environment.apiUrl}/carnets/titular`;

  constructor(private http: HttpClient) {}

  buscar(q: string, page: number, limit: number) {
    const params = { q, page, limit };
    return this.http.get<{ data: Pagina<ResultadoBusquedaCarnet> }>(
      `${environment.apiUrl}/carnets/buscar`, { params }
    ).pipe(map(({ data }) => data));
  }

  kardex(titularId: number) {
    return this.http.get<{ data: KardexTitular }>(`${this.base}/${titularId}/kardex`).pipe(map(({ data }) => data));
  }

  emitir(titularId: number, personas: number[], operacionId: string) {
    return this.http.post<{ data: ConteosCarnet & { emisiones: NumeroEmisionCarnet[] } }>(`${this.base}/${titularId}/emisiones`, { personas, operacionId }).pipe(
      map(({ data }) => data)
    );
  }

  bitacora(gestion?: number, pagina = 1) {
    const params: Record<string, number> = { pagina };
    if (gestion !== undefined) params['gestion'] = gestion;
    return this.http.get<{ data: BitacoraCarnets }>(`${environment.apiUrl}/carnets/bitacora`, { params }).pipe(map(({ data }) => data));
  }

  regionesConFirma() {
    return this.http.get<{ data: { regional: string; jefeMedico: string | null }[] }>(`${environment.apiUrl}/carnets/firmas`).pipe(map(({ data }) => data));
  }

  firmaRegional(regional: string) {
    const segmento = encodeURIComponent(regional);
    return this.http.get<{ data: FirmaRegionalCarnet | null }>(`${environment.apiUrl}/carnets/firmas/${segmento}`).pipe(map(({ data }) => data));
  }

  guardarFirma(regional: string, jefeMedico: string, imagen: File) {
    const form = new FormData();
    form.append('jefeMedico', jefeMedico);
    form.append('firma', imagen);
    const segmento = encodeURIComponent(regional);
    return this.http.put<{ data: FirmaRegionalCarnet }>(`${environment.apiUrl}/carnets/firmas/${segmento}`, form).pipe(map(({ data }) => data));
  }
}
