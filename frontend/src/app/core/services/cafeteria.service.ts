import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  CafArticulo, CafCaja, CafCajaCompleta, CafCategoria, CafCierreCaja, CafCliente, CafEstadoVenta,
  CafMovimiento, CafNotificacion, CafNuevaVenta, CafPromocion, CafPromocionAplicable, CafReporteVentas,
  CafResumenCaja, CafTipoAjuste, CafVenta
} from '../models/cafeteria.model';

type Envoltorio<T> = { data: T };

@Injectable({ providedIn: 'root' })
export class CafeteriaService {
  private readonly api = `${environment.apiUrl}/cafeteria`;

  constructor(private http: HttpClient) {}

  private get<T>(ruta: string, params?: Record<string, string | undefined>): Observable<T> {
    let p = new HttpParams();
    Object.entries(params ?? {}).forEach(([k, v]) => { if (v) { p = p.set(k, v); } });
    return this.http.get<Envoltorio<T>>(`${this.api}${ruta}`, { params: p }).pipe(map(r => r.data));
  }
  private post<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.post<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }
  private put<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.put<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }
  private patch<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.patch<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }

  // ── Catálogo ──────────────────────────────────────────────────
  listarCategorias(incluirInactivas = false): Observable<CafCategoria[]> {
    return this.get('/categorias', { inactivas: incluirInactivas ? '1' : undefined });
  }
  crearCategoria(datos: { ctg_nombre: string }): Observable<CafCategoria> { return this.post('/categorias', datos); }
  actualizarCategoria(id: number, datos: Partial<CafCategoria>): Observable<CafCategoria> { return this.put(`/categorias/${id}`, datos); }

  listarArticulos(incluirInactivos = false): Observable<CafArticulo[]> {
    return this.get('/articulos', { inactivos: incluirInactivos ? '1' : undefined });
  }
  crearArticulo(datos: Partial<CafArticulo>): Observable<CafArticulo> { return this.post('/articulos', datos); }

  // Imagen: viaja como multipart y se descarga como blob porque la API exige JWT (un <img src> directo no lo envía).
  subirImagen(id: number, archivo: File): Observable<CafArticulo> {
    const datos = new FormData();
    datos.append('imagen', archivo);
    return this.http.post<Envoltorio<CafArticulo>>(`${this.api}/articulos/${id}/imagen`, datos).pipe(map(r => r.data));
  }
  quitarImagen(id: number): Observable<CafArticulo> {
    return this.http.delete<Envoltorio<CafArticulo>>(`${this.api}/articulos/${id}/imagen`).pipe(map(r => r.data));
  }
  obtenerImagen(id: number): Observable<Blob> {
    return this.http.get(`${this.api}/articulos/${id}/imagen`, { responseType: 'blob' });
  }
  actualizarArticulo(id: number, datos: Partial<CafArticulo>): Observable<CafArticulo> { return this.put(`/articulos/${id}`, datos); }

  // ── Inventario ────────────────────────────────────────────────
  ajustarStock(id: number, datos: { tipo: CafTipoAjuste; cantidad: number; motivo?: string }): Observable<CafArticulo> {
    return this.post(`/articulos/${id}/stock`, datos);
  }
  listarMovimientos(id: number): Observable<CafMovimiento[]> { return this.get(`/articulos/${id}/movimientos`); }
  stockBajo(): Observable<CafArticulo[]> { return this.get('/reportes/stock-bajo'); }

  // ── Clientes ──────────────────────────────────────────────────
  buscarClientes(termino: string): Observable<CafCliente[]> { return this.get('/clientes', { q: termino }); }
  crearCliente(datos: Partial<CafCliente>): Observable<CafCliente> { return this.post('/clientes', datos); }
  actualizarCliente(id: number, datos: Partial<CafCliente>): Observable<CafCliente> { return this.put(`/clientes/${id}`, datos); }

  // ── Caja ──────────────────────────────────────────────────────
  turnoActivo(): Observable<CafCaja | null> { return this.get('/caja/turno-activo'); }
  abrirCaja(montoApertura: number): Observable<CafCaja> { return this.post('/caja/abrir', { montoApertura }); }
  resumenTurno(): Observable<{ caja: CafCajaCompleta; resumen: CafResumenCaja }> { return this.get('/caja/resumen'); }
  cerrarCaja(id: number, datos: { montoCierreReal: number; observaciones?: string }): Observable<CafCierreCaja> {
    return this.post(`/caja/${id}/cerrar`, datos);
  }
  historialCajas(): Observable<CafCajaCompleta[]> { return this.get('/caja/historial'); }

  // ── Promociones ───────────────────────────────────────────────
  listarPromociones(): Observable<CafPromocion[]> { return this.get('/promociones'); }
  crearPromocion(datos: Partial<CafPromocion>): Observable<CafPromocion> { return this.post('/promociones', datos); }
  editarPromocion(id: number, datos: Partial<CafPromocion>): Observable<CafPromocion> { return this.put(`/promociones/${id}`, datos); }
  alternarPromocion(id: number, activo: boolean): Observable<CafPromocion> { return this.patch(`/promociones/${id}`, { prm_activo: activo }); }
  promocionesAplicables(articuloIds: number[], subtotal: number, hayCliente: boolean): Observable<CafPromocionAplicable[]> {
    return this.post('/promociones/aplicables', { articuloIds, subtotal, hayCliente });
  }

  // ── Ventas ────────────────────────────────────────────────────
  crearVenta(venta: CafNuevaVenta): Observable<CafVenta> { return this.post('/ventas', venta); }
  listarPendientes(): Observable<CafVenta[]> { return this.get('/ventas/pendientes'); }
  cambiarEstado(ventaId: number, estado: CafEstadoVenta): Observable<CafVenta> {
    return this.patch(`/ventas/${ventaId}/estado`, { estado });
  }

  // ── Notificaciones ────────────────────────────────────────────
  listarNotificaciones(incluirLeidas = false): Observable<CafNotificacion[]> {
    return this.get('/notificaciones', { todas: incluirLeidas ? '1' : undefined });
  }
  contarNotificaciones(): Observable<{ no_leidas: number }> { return this.get('/notificaciones/contador'); }
  marcarNotificacionLeida(id: number): Observable<{ marcadas: number }> { return this.post(`/notificaciones/${id}/leida`, {}); }
  marcarNotificacionesLeidas(): Observable<{ marcadas: number }> { return this.post('/notificaciones/leidas', {}); }

  // ── Reportes ──────────────────────────────────────────────────
  reporteVentas(desde: string, hasta: string): Observable<CafReporteVentas> {
    return this.get('/reportes/ventas', { desde, hasta });
  }
}
