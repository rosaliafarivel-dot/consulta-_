import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

export type CategoriaPlanilla = 'PENDIENTE' | 'POR_PAGAR' | 'AL_DIA' | 'FUERA_PLAZO' | 'SIN_CLASIFICAR';
export interface RegistroSeguimiento {
  clave: string;
  empresaId: number;
  razonSocial: string;
  nit: string;
  planillaId: number | null;
  periodo: string | null;
  categoria: CategoriaPlanilla;
  estado: string;
  estadoAporte: string | null;
  estadoPago: string | null;
  fechaRegistro: string | null;
  fechaLimite: string | null;
  fechaPago: string | null;
  diasRestantes: number | null;
  diasVencidos: number | null;
  regularizadaFueraPlazo: boolean;
  importePendiente: number | null;
  indicador: string | null;
}
export interface RespuestaSeguimiento {
  registros: RegistroSeguimiento[];
  resumen: Record<CategoriaPlanilla, number> & { empresas: number };
  total: number;
  pagina: number;
  paginas: number;
  fechaConsulta: string;
  advertencia?: string | null;
}
@Injectable({ providedIn: 'root' })
export class SeguimientoPlanillasService {
  private http = inject(HttpClient);
  consultar(q: string, categoria: string, orden: string, pagina: number) {
    return this.http.get<{ data: RespuestaSeguimiento }>(`${environment.apiUrl}/cotizaciones/planillas/seguimiento`, {
      params: { q, categoria, orden, pagina },
    }).pipe(map(res => res.data));
  }
}
