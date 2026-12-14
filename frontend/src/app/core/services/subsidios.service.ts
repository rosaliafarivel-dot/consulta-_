import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FormularioFisico {
  serie: string;
  numero: number;
  estado: string;
  medico: string | null;
  establecimiento: string | null;
}

export interface PersonaLote {
  id: number; nombres: string; primerApellido: string; segundoApellido: string | null; numeroDocumento: string | null;
}
export interface LoteDesvinculacion {
  id: number; numero: string; estado: string; empresaId: number;
  causalPorDefecto: string | null; fechaPorDefecto: string | null;
  empresa?: { razonSocial: string };
  documentos?: { tipoDocumento: string; numeroDocumento: string | null }[];
  detalles: { fueraDePlazo: boolean; numeroFormulario: string | null; id: number; personaId: number; causal: string; fechaDesvinculacion: string; persona: PersonaLote }[];
}

export interface ReconocimientoSubsidio {
  numero: string;
  estado: string;
  empresa?: { razonSocial: string } | null;
  montoSolicitado: number | string;
}

interface DatosLote {
  empresaId: number;
  causalPorDefecto: string;
  fechaPorDefecto: string;
}

@Injectable({ providedIn: 'root' })
export class SubsidiosService {
  private readonly base = environment.apiUrl;
  constructor(private http: HttpClient) {}

  formularios(): Observable<FormularioFisico[]> {
    return this.http.get<{ data: FormularioFisico[] }>(`${this.base}/formularios`).pipe(map(r => r.data));
  }

  cargarFormularios(serie: string, desde: number, hasta: number): Observable<{ creados: number; existentes: number }> {
    return this.http.post<{ data: { creados: number; existentes: number } }>(
      `${this.base}/formularios/cargar`, { serie, desde, hasta }
    ).pipe(map(r => r.data));
  }

  lotes(): Observable<LoteDesvinculacion[]> {
    return this.http.get<{ data: LoteDesvinculacion[] }>(`${this.base}/lotes-desvinculacion`).pipe(map(r => r.data));
  }

  crearLote(datos: DatosLote): Observable<LoteDesvinculacion> {
    return this.http.post<{ data: LoteDesvinculacion }>(`${this.base}/lotes-desvinculacion`, datos).pipe(map(r => r.data));
  }

  candidatosLote(id: number, q = '', page = 1): Observable<{ items: PersonaLote[]; total: number }> {
    return this.http.get<{ data: { items: PersonaLote[]; total: number } }>(`${this.base}/lotes-desvinculacion/${id}/candidatos`, {
      params: { q, page }
    }).pipe(map(r => r.data));
  }

  agregarTrabajadores(id: number, personaIds: number[]): Observable<LoteDesvinculacion> {
    return this.http.post<{ data: LoteDesvinculacion }>(`${this.base}/lotes-desvinculacion/${id}/detalles`, { personaIds }).pipe(map(r => r.data));
  }

  guardarFormularioBaja(loteId:number, detalleId:number, numeroFormulario:string) {
    return this.http.patch<{data:{numeroFormulario:string|null}}>(this.base + '/lotes-desvinculacion/' + loteId + '/detalles/' + detalleId + '/formulario', {numeroFormulario});
  }
  quitarTrabajador(id: number, detalleId: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/lotes-desvinculacion/${id}/detalles/${detalleId}`);
  }

  revisarLote(id: number): Observable<{ lote: LoteDesvinculacion; listoParaProcesar: boolean; advertencias: { mensaje: string }[] }> {
    return this.http.post<{ data: { lote: LoteDesvinculacion; listoParaProcesar: boolean; advertencias: { mensaje: string }[] } }>(
      `${this.base}/lotes-desvinculacion/${id}/revisar`, {}
    ).pipe(map(r => r.data));
  }

  reconocimientos(): Observable<ReconocimientoSubsidio[]> {
    return this.http.get<{ data: ReconocimientoSubsidio[] }>(`${this.base}/incapacidades/reconocimientos/lista`).pipe(map(r => r.data));
  }
}
