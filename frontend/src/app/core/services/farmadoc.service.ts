import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  CargaMovimiento, Dashboard, DetalleMovimiento, FarmadocCategoria, FarmadocDepartamento, FarmadocInsumo,
  FarmadocMovimiento, FarmadocSucursal, GuardarCargaPayload, Historial, ListaNotificaciones, MatrizPermisos,
  MisPermisos, RolFarmadoc, MapaSucursales, StockSucursal
} from '../models/farmadoc.model';

type Params = Record<string, string | number | null | undefined>;

/** Cliente de la API `/api/farmadoc` (reporte mensual de movimientos de insumos, Kardex por sucursal). */
@Injectable({ providedIn: 'root' })
export class FarmadocService {
  private readonly base = `${environment.apiUrl}/farmadoc`;

  constructor(private http: HttpClient) {}

  /** Mensaje legible de un error HTTP del backend (`{ error: { message } }`). */
  static mensajeError(err: any, porDefecto = 'No se pudo completar la operación.'): string {
    return err?.error?.error?.message ?? porDefecto;
  }

  private get<T>(ruta: string, params?: Params): Observable<T> {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(params ?? {})) {
      if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    }
    return this.http.get<{ data: T }>(`${this.base}${ruta}`, { params: p }).pipe(map(r => r.data));
  }

  private enviar<T>(metodo: 'post' | 'put' | 'patch', ruta: string, cuerpo: unknown = {}): Observable<T> {
    const url = `${this.base}${ruta}`;
    const peticion =
      metodo === 'post' ? this.http.post<{ data: T }>(url, cuerpo)
      : metodo === 'put' ? this.http.put<{ data: T }>(url, cuerpo)
      : this.http.patch<{ data: T }>(url, cuerpo);
    return peticion.pipe(map(r => r.data));
  }

  // ── Permisos del usuario actual ─────────────────────────────────
  misPermisos(): Observable<MisPermisos> { return this.get('/permisos/mis'); }

  // ── Movimiento mensual ──────────────────────────────────────────
  obtenerCarga(params: { mes?: number; anio?: number; sucursalId?: number | null }): Observable<CargaMovimiento> {
    return this.get('/movimientos/carga', params);
  }
  guardarCarga(cuerpo: GuardarCargaPayload): Observable<{ resultado: string; movimiento: FarmadocMovimiento }> {
    return this.enviar('put', '/movimientos/carga', cuerpo);
  }
  listarPendientes(): Observable<FarmadocMovimiento[]> { return this.get('/movimientos/pendientes'); }
  validar(id: number): Observable<FarmadocMovimiento> { return this.enviar('post', `/movimientos/${id}/validar`); }
  rechazar(id: number, comentario: string): Observable<FarmadocMovimiento> {
    return this.enviar('post', `/movimientos/${id}/rechazar`, { comentario });
  }
  historial(params: { anio?: number; mes?: number | null; sucursalId?: number | null }): Observable<Historial> {
    return this.get('/movimientos/historial', params);
  }
  detalle(id: number): Observable<DetalleMovimiento> { return this.get(`/movimientos/${id}`); }

  // ── Reportes ────────────────────────────────────────────────────
  dashboard(params: { mes?: number; anio?: number; departamentoId?: number | null; sucursalId?: number | null }): Observable<Dashboard> {
    return this.get('/reportes/dashboard', params);
  }
  /** CSV de movimientos validados. Se pide como blob para poder adjuntar el token. */
  exportarCsv(params: { mes: number; anio: number; departamentoId?: number | null; sucursalId?: number | null }): Observable<Blob> {
    let p = new HttpParams().set('mes', params.mes).set('anio', params.anio);
    if (params.departamentoId) p = p.set('departamentoId', params.departamentoId);
    if (params.sucursalId) p = p.set('sucursalId', params.sucursalId);
    return this.http.get(`${this.base}/reportes/exportar`, { params: p, responseType: 'blob' });
  }

  // ── Catálogo ────────────────────────────────────────────────────
  listarCategorias(): Observable<FarmadocCategoria[]> { return this.get('/categorias'); }
  listarInsumos(): Observable<FarmadocInsumo[]> { return this.get('/insumos'); }
  crearInsumo(d: Partial<FarmadocInsumo>): Observable<FarmadocInsumo> { return this.enviar('post', '/insumos', d); }
  editarInsumo(id: number, d: Partial<FarmadocInsumo>): Observable<FarmadocInsumo> { return this.enviar('put', `/insumos/${id}`, d); }

  // ── Mapa de inicio ──────────────────────────────────────────────
  mapa(): Observable<MapaSucursales> { return this.get('/mapa'); }
  stockSucursal(id: number): Observable<StockSucursal> { return this.get(`/mapa/sucursales/${id}/stock`); }

  // ── Organización ────────────────────────────────────────────────
  listarDepartamentos(): Observable<FarmadocDepartamento[]> { return this.get('/departamentos'); }
  crearDepartamento(d: { fdd_nombre: string; fdd_descripcion?: string; sucursal_inicial: { fds_nombre: string; fds_direccion?: string } }): Observable<FarmadocDepartamento> {
    return this.enviar('post', '/departamentos', d);
  }
  editarDepartamento(id: number, d: { fdd_nombre: string; fdd_descripcion?: string }): Observable<FarmadocDepartamento> {
    return this.enviar('put', `/departamentos/${id}`, d);
  }
  estadoDepartamento(id: number, activo: boolean): Observable<FarmadocDepartamento> {
    return this.enviar('patch', `/departamentos/${id}/estado`, { fdd_activo: activo });
  }
  listarSucursales(): Observable<FarmadocSucursal[]> { return this.get('/sucursales'); }
  crearSucursal(d: { fds_nombre: string; fds_direccion?: string; fds_departamento_id: number }): Observable<FarmadocSucursal> {
    return this.enviar('post', '/sucursales', d);
  }
  editarSucursal(id: number, d: { fds_nombre: string; fds_direccion?: string; fds_departamento_id: number }): Observable<FarmadocSucursal> {
    return this.enviar('put', `/sucursales/${id}`, d);
  }
  estadoSucursal(id: number, activo: boolean): Observable<FarmadocSucursal> {
    return this.enviar('patch', `/sucursales/${id}/estado`, { fds_activo: activo });
  }

  // ── Roles y permisos ────────────────────────────────────────────
  listarRoles(): Observable<RolFarmadoc[]> { return this.get('/roles'); }
  guardarPermisos(rolId: number, permisos: MatrizPermisos): Observable<{ rls_id: number; permisos: MatrizPermisos }> {
    return this.enviar('put', `/roles/${rolId}/permisos`, { permisos });
  }

  // ── Notificaciones ──────────────────────────────────────────────
  listarNotificaciones(soloNoLeidas = false): Observable<ListaNotificaciones> {
    return this.get('/notificaciones', { soloNoLeidas: soloNoLeidas ? 'true' : undefined });
  }
  marcarLeida(id: number): Observable<unknown> { return this.enviar('patch', `/notificaciones/${id}/leida`); }
  marcarTodasLeidas(): Observable<{ marcadas: number }> { return this.enviar('post', '/notificaciones/leer-todas'); }
}
