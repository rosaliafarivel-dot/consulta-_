import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

// El tipo y la lista viven en core/utils/sangre.util.ts, derivados uno del
// otro. Se importa para usarlo acá y se re-exporta porque las pantallas de
// banco de sangre lo vienen importando desde este servicio.
import { TipoSangre } from '../utils/sangre.util';
export type { TipoSangre };
export type Componente = 'sangre_total' | 'plasma' | 'plaquetas' | 'globulos_rojos';

export interface DonanteSangre {
  dsg_id: number;
  dsg_ci: string;
  dsg_nombre: string;
  dsg_tipo_sangre: TipoSangre;
  dsg_telefono: string | null;
  dsg_fecha_ultima_donacion: string | null;
  dsg_apto: boolean;
}

export interface UnidadSangre {
  uds_id: number;
  uds_codigo: string;
  uds_tipo_sangre: TipoSangre;
  uds_componente: Componente;
  uds_donante_id: number | null;
  uds_fecha_extraccion: string;
  uds_fecha_vencimiento: string;
  uds_estado: 'disponible' | 'reservada' | 'transfundida' | 'descartada';
}

export interface SolicitudTransfusion {
  sot_id: number;
  sot_asegurado_id: number | null;
  sot_ci: string;
  sot_paciente: string;
  sot_medico_id: number | null;
  sot_tipo_sangre_requerido: TipoSangre;
  sot_componente_requerido: Componente;
  sot_cantidad_unidades: number;
  sot_urgente: boolean;
  sot_estado: 'pendiente' | 'autorizada' | 'transfundida' | 'cancelada';
  sot_unidad_asignada_id: number | null;
  sot_creado_en: string;
}

@Injectable({ providedIn: 'root' })
export class BancoSangreService {
  private base = `${environment.apiUrl}/banco-sangre`;

  constructor(private http: HttpClient) {}

  // ── Donantes ─────────────────────────────────────────────────────
  listarDonantes(): Observable<DonanteSangre[]> {
    return this.http.get<{ data: DonanteSangre[] }>(`${this.base}/donantes`).pipe(map(({ data }) => data));
  }

  crearDonante(datos: { ci: string; nombre: string; tipoSangre: TipoSangre; telefono?: string | null }): Observable<DonanteSangre> {
    return this.http.post<{ data: DonanteSangre }>(`${this.base}/donantes`, datos).pipe(map(({ data }) => data));
  }

  // ── Unidades ─────────────────────────────────────────────────────
  listarUnidades(filtros: { estado?: string; tipoSangre?: string } = {}): Observable<UnidadSangre[]> {
    const params: Record<string, string> = {};
    if (filtros.estado) { params['estado'] = filtros.estado; }
    if (filtros.tipoSangre) { params['tipoSangre'] = filtros.tipoSangre; }
    return this.http.get<{ data: UnidadSangre[] }>(`${this.base}/unidades`, { params }).pipe(map(({ data }) => data));
  }

  ingresarUnidad(datos: {
    tipoSangre: TipoSangre; componente: Componente; donanteId?: number | null;
    fechaExtraccion: string; fechaVencimiento: string;
  }): Observable<UnidadSangre> {
    return this.http.post<{ data: UnidadSangre }>(`${this.base}/unidades`, datos).pipe(map(({ data }) => data));
  }

  descartarUnidad(id: number, motivo?: string): Observable<UnidadSangre> {
    return this.http.patch<{ data: UnidadSangre }>(`${this.base}/unidades/${id}/descartar`, { motivo }).pipe(map(({ data }) => data));
  }

  // ── Solicitudes ──────────────────────────────────────────────────
  listarSolicitudes(filtros: { ci?: string; estado?: string } = {}): Observable<SolicitudTransfusion[]> {
    const params: Record<string, string> = {};
    if (filtros.ci) { params['ci'] = filtros.ci; }
    if (filtros.estado) { params['estado'] = filtros.estado; }
    return this.http.get<{ data: SolicitudTransfusion[] }>(`${this.base}/solicitudes`, { params }).pipe(map(({ data }) => data));
  }

  crearSolicitud(datos: {
    aseguradoId?: number | null; ci: string; paciente: string; medicoId?: number | null;
    tipoSangreRequerido: TipoSangre; componenteRequerido: Componente; cantidadUnidades: number; urgente?: boolean;
  }): Observable<SolicitudTransfusion> {
    return this.http.post<{ data: SolicitudTransfusion }>(`${this.base}/solicitudes`, datos).pipe(map(({ data }) => data));
  }

  autorizarSolicitud(id: number): Observable<SolicitudTransfusion> {
    return this.http.patch<{ data: SolicitudTransfusion }>(`${this.base}/solicitudes/${id}/autorizar`, {}).pipe(map(({ data }) => data));
  }

  transfundir(id: number): Observable<SolicitudTransfusion> {
    return this.http.patch<{ data: SolicitudTransfusion }>(`${this.base}/solicitudes/${id}/transfundir`, {}).pipe(map(({ data }) => data));
  }

  cancelarSolicitud(id: number): Observable<SolicitudTransfusion> {
    return this.http.patch<{ data: SolicitudTransfusion }>(`${this.base}/solicitudes/${id}/cancelar`, {}).pipe(map(({ data }) => data));
  }
}
