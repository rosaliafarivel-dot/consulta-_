import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export type TipoApiToken = 'institucional' | 'empresa';
export type EstadoApiToken = 'activo' | 'revocado';

export interface ApiToken {
  atk_id: number;
  atk_consumidor: string;
  atk_tipo: TipoApiToken;
  atk_empresa_id: number | null;
  atk_empresa: { mpr_id: number; mpr_razon_social: string } | null;
  atk_prefijo: string;
  atk_scopes: string[];
  atk_estado: EstadoApiToken;
  atk_expira_en: string | null;
  atk_ultimo_uso_en: string | null;
  atk_notas: string | null;
  atk_creado_en: string;
  atk_revocado_en: string | null;
  /** El servidor lo entrega una sola vez al emitir o rotar el token. */
  atk_token?: string;
}

export interface CatalogoApiTokens {
  scopes: { codigo: string; descripcion: string }[];
  perfiles: { codigo: string; nombre: string; tipo: TipoApiToken; scopes: string[] }[];
  tipos: TipoApiToken[];
}

export interface AccesoApi {
  aac_id: number;
  aac_token_id: number | null;
  aac_consumidor: string | null;
  aac_prefijo: string | null;
  aac_fecha: string;
  aac_metodo: string;
  aac_ruta: string;
  aac_scope: string | null;
  aac_status: number;
  aac_duracion_ms: number;
  aac_ip: string;
  aac_user_agent: string | null;
}

export interface ParametroEndpoint {
  nombre: string;
  en: 'query' | 'ruta';
  requerido: boolean;
  tipo: string;
  descripcion: string;
  ejemplo: string;
}

export interface EndpointInterop {
  metodo: string;
  ruta: string;
  scope: string | null;
  grupo: string;
  resumen: string;
  descripcion: string;
  parametros: ParametroEndpoint[];
  cuerpo: unknown | null;
  statusRespuesta: number;
  ejemploRespuesta: unknown;
  curl: string;
}

export interface CatalogoEndpoints {
  base: string;
  soloLectura: boolean;
  autenticacion: { esquema: string; formato: string; encabezado: string; nota: string };
  endpoints: EndpointInterop[];
  errores: { status: number; code: string; cuando: string }[];
}

export interface DatosEmision {
  atk_consumidor: string;
  atk_tipo: TipoApiToken;
  atk_empresa_id?: number | null;
  atk_scopes: string[];
  atk_expira_en?: string | null;
  atk_notas?: string | null;
}

interface ApiTokenDto {
  id: number;
  consumidor: string;
  tipo: TipoApiToken;
  empresaId?: number | null;
  empresa: { id: number; razonSocial: string } | null;
  prefijo: string;
  scopes: string[];
  estado: EstadoApiToken;
  expiraEn: string | null;
  ultimoUsoEn: string | null;
  notas: string | null;
  creadoEn: string;
  revocadoEn: string | null;
  token?: string;
}

interface AccesoApiDto {
  id: number;
  tokenId: number | null;
  consumidor: string | null;
  prefijo: string | null;
  fecha: string;
  metodo: string;
  ruta: string;
  scope: string | null;
  status: number;
  duracionMs: number;
  ip: string;
  userAgent: string | null;
}

/** Administración de credenciales para la API REST de interoperabilidad. */
@Injectable({ providedIn: 'root' })
export class ApiTokenService {
  private readonly base = `${environment.apiUrl}/api-tokens`;

  constructor(private http: HttpClient) {}

  listar(estado?: EstadoApiToken): Observable<ApiToken[]> {
    let params = new HttpParams();
    if (estado) params = params.set('estado', estado);
    return this.http.get<{ data: ApiTokenDto[] }>(this.base, { params }).pipe(
      map(({ data }) => data.map(token => this.mapearToken(token)))
    );
  }

  catalogo(): Observable<CatalogoApiTokens> {
    return this.http.get<{ data: CatalogoApiTokens }>(`${this.base}/catalogo`).pipe(map(({ data }) => data));
  }

  emitir(datos: DatosEmision): Observable<ApiToken> {
    const body = {
      consumidor: datos.atk_consumidor,
      tipo: datos.atk_tipo,
      empresaId: datos.atk_empresa_id ?? null,
      scopes: datos.atk_scopes,
      expiraEn: datos.atk_expira_en ?? null,
      notas: datos.atk_notas ?? null
    };
    return this.http.post<{ data: ApiTokenDto }>(this.base, body).pipe(map(({ data }) => this.mapearToken(data)));
  }

  revocar(id: number): Observable<ApiToken> {
    return this.http.post<{ data: ApiTokenDto }>(`${this.base}/${id}/revocar`, {}).pipe(
      map(({ data }) => this.mapearToken(data))
    );
  }

  rotar(id: number): Observable<ApiToken> {
    return this.http.post<{ data: ApiTokenDto }>(`${this.base}/${id}/rotar`, {}).pipe(
      map(({ data }) => this.mapearToken(data))
    );
  }

  endpoints(): Observable<CatalogoEndpoints> {
    return this.http.get<{ data: CatalogoEndpoints }>(`${this.base}/endpoints`).pipe(map(({ data }) => data));
  }

  accesos(filtro: { tokenId?: number; status?: number; desde?: string; hasta?: string } = {}): Observable<AccesoApi[]> {
    let params = new HttpParams();
    if (filtro.tokenId) params = params.set('tokenId', String(filtro.tokenId));
    if (filtro.status !== undefined) params = params.set('status', String(filtro.status));
    if (filtro.desde) params = params.set('desde', filtro.desde);
    if (filtro.hasta) params = params.set('hasta', filtro.hasta);
    return this.http.get<{ data: AccesoApiDto[] }>(`${this.base}/accesos`, { params }).pipe(
      map(({ data }) => data.map(acceso => ({
        aac_id: acceso.id,
        aac_token_id: acceso.tokenId,
        aac_consumidor: acceso.consumidor,
        aac_prefijo: acceso.prefijo,
        aac_fecha: acceso.fecha,
        aac_metodo: acceso.metodo,
        aac_ruta: acceso.ruta,
        aac_scope: acceso.scope,
        aac_status: acceso.status,
        aac_duracion_ms: acceso.duracionMs,
        aac_ip: acceso.ip,
        aac_user_agent: acceso.userAgent
      })))
    );
  }

  private mapearToken(token: ApiTokenDto): ApiToken {
    return {
      atk_id: token.id,
      atk_consumidor: token.consumidor,
      atk_tipo: token.tipo,
      atk_empresa_id: token.empresaId ?? token.empresa?.id ?? null,
      atk_empresa: token.empresa ? { mpr_id: token.empresa.id, mpr_razon_social: token.empresa.razonSocial } : null,
      atk_prefijo: token.prefijo,
      atk_scopes: token.scopes,
      atk_estado: token.estado,
      atk_expira_en: token.expiraEn,
      atk_ultimo_uso_en: token.ultimoUsoEn,
      atk_notas: token.notas,
      atk_creado_en: token.creadoEn,
      atk_revocado_en: token.revocadoEn,
      atk_token: token.token
    };
  }
}
