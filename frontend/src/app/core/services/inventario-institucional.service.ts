import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import {
  IinAccesos, IinAjusteResumen, IinCatalogos, IinNuevaTransferencia, IinTransferenciaDetalle, IinTransferenciaResumen, IinCierreCompleto, IinCierrePreview, IinCierreResumen, IinIngresoDetalle, IinIngresoResumen, IinInventario,
  IinKardexFila, IinLoteDisponible, IinNuevaSalida, IinNuevoIngreso, IinPagina, IinProducto, IinProductoCierre, IinProveedor,
  IinSalidaDetalle, IinSalidaResumen, IinNuevoReembolso, IinReembolso
} from '../models/inventario-institucional.model';

type Envoltorio<T> = { data: T };
type Params = Record<string, string | number | boolean | null | undefined>;

export const ROLES_ESCRITURA_IIN = ['admin', 'encargado_inventario', 'auxiliar_inventario'];
export const ROLES_SUPERVISION_IIN = ['admin', 'encargado_inventario'];

@Injectable({ providedIn: 'root' })
export class InventarioInstitucionalService {
  private readonly api = `${environment.apiUrl}/inventario-institucional`;

  constructor(private http: HttpClient, private auth: AuthService) {}

  /** Solo los roles de escritura ven los botones de registrar; la API lo exige igualmente. */
  get puedeEscribir(): boolean {
    return ROLES_ESCRITURA_IIN.includes(this.auth.obtenerRolActual()?.rls_codigo ?? '');
  }

  /** Anular salidas, dar de baja stock y fijar mínimos: solo admin y encargado (la API lo exige igualmente). */
  get puedeSupervisar(): boolean {
    return ROLES_SUPERVISION_IIN.includes(this.auth.obtenerRolActual()?.rls_codigo ?? '');
  }

  private get<T>(ruta: string, params?: Params): Observable<T> {
    let p = new HttpParams();
    Object.entries(params ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) { p = p.set(k, String(v)); } });
    return this.http.get<Envoltorio<T>>(`${this.api}${ruta}`, { params: p }).pipe(map(r => r.data));
  }
  private put<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.put<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }
  private patch<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.patch<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }
  private post<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.post<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }

  catalogos(): Observable<IinCatalogos> { return this.get('/catalogos'); }
  buscarProductos(buscar: string): Observable<IinProducto[]> { return this.get('/productos', { buscar }); }
  lotesDeProducto(id: number, almacenId?: number | null): Observable<IinLoteDisponible[]> { return this.get(`/productos/${id}/lotes`, { almacen_id: almacenId }); }
  proveedores(buscar?: string): Observable<IinProveedor[]> { return this.get('/proveedores', { buscar }); }
  crearProveedor(datos: { nombre: string; telefono?: string }): Observable<IinProveedor> { return this.post('/proveedores', datos); }

  inventario(filtros: Params): Observable<IinInventario> { return this.get('/inventario', filtros); }
  kardex(filtros: Params): Observable<IinKardexFila[]> { return this.get('/kardex', filtros); }

  siguienteNumeroIngreso(): Observable<{ numero_nota: string }> { return this.get('/ingresos/siguiente-numero'); }
  crearIngreso(datos: IinNuevoIngreso): Observable<{ ingreso_id: number; numero_nota: string; items: number }> { return this.post('/ingresos', datos); }
  ingresos(filtros: Params): Observable<IinPagina<IinIngresoResumen>> { return this.get('/ingresos', filtros); }
  ingreso(id: number): Observable<IinIngresoDetalle> { return this.get(`/ingresos/${id}`); }

  siguienteNumeroSalida(): Observable<{ numero_salida: number }> { return this.get('/salidas/siguiente-numero'); }
  crearSalida(datos: IinNuevaSalida): Observable<{ salida_id: number; numero_salida: number; items: number }> { return this.post('/salidas', datos); }
  salidas(filtros: Params): Observable<IinPagina<IinSalidaResumen>> { return this.get('/salidas', filtros); }
  salida(id: number): Observable<IinSalidaDetalle> { return this.get(`/salidas/${id}`); }

  anularSalida(id: number, motivo: string): Observable<{ salida_id: number; numero_salida: number; lotes_repuestos: number }> { return this.post(`/salidas/${id}/anular`, { motivo }); }
  ajustes(filtros: Params): Observable<IinPagina<IinAjusteResumen>> { return this.get('/ajustes', filtros); }
  crearAjuste(datos: { tipo: string; motivo: string; fecha: string; items: { lote_id: number; cantidad: number }[] }): Observable<{ lotes: number; unidades: number }> { return this.post('/ajustes', datos); }
  /** Con almacenId: mínimo de ese almacén (null lo quita). Sin almacenId: mínimo general del producto. */
  stockMinimo(id: number, stock_minimo: number | null, almacenId?: number | null): Observable<{ id: number; almacen_id: number | null; stock_minimo: number | null }> {
    return this.patch(`/productos/${id}/stock-minimo`, { stock_minimo, almacen_id: almacenId || undefined });
  }

  transferencias(filtros: Params): Observable<IinPagina<IinTransferenciaResumen>> { return this.get('/transferencias', filtros); }
  transferencia(id: number): Observable<IinTransferenciaDetalle> { return this.get(`/transferencias/${id}`); }
  crearTransferencia(datos: IinNuevaTransferencia): Observable<{ transferencia_id: number; numero: number; items: number }> { return this.post('/transferencias', datos); }
  anularTransferencia(id: number, motivo: string): Observable<{ transferencia_id: number; numero: number; lotes_repuestos: number }> { return this.post(`/transferencias/${id}/anular`, { motivo }); }

  accesos(): Observable<IinAccesos> { return this.get('/accesos'); }
  guardarAccesos(usuarioId: number, almacen_ids: number[]): Observable<{ usuario_id: number; almacen_ids: number[] }> { return this.put(`/accesos/${usuarioId}`, { almacen_ids }); }

  cierres(): Observable<IinCierreResumen[]> { return this.get('/cierres'); }
  previewCierre(periodo: string, almacenId: number): Observable<IinCierrePreview> { return this.get('/cierres/preview', { periodo, almacen_id: almacenId }); }
  productoCierre(id: number, periodo: string, almacenId: number): Observable<IinProductoCierre> { return this.get(`/cierres/productos/${id}/preview`, { periodo, almacen_id: almacenId }); }
  cerrarMes(datos: { periodo: string; almacen_id: number; observacion?: string }): Observable<{ cierre_id: number; periodo: string; total_items: number; mensaje: string }> {
    return this.post('/cierres', datos);
  }
  cierre(id: number): Observable<IinCierreCompleto> { return this.get(`/cierres/${id}`); }

  reembolsos(filtros: Params): Observable<IinPagina<IinReembolso>> { return this.get('/reembolsos', filtros); }
  reembolso(id: number): Observable<IinReembolso> { return this.get(`/reembolsos/${id}`); }
  crearReembolso(datos: IinNuevoReembolso): Observable<IinReembolso> { return this.post('/reembolsos', datos); }
}
