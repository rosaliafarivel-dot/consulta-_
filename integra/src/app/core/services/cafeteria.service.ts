import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  CafArticulo, CafCaja, CafCategoria, CafCliente, CafEstadoVenta, CafNuevaVenta,
  CafPromocionAplicable, CafVenta
} from '../models/cafeteria.model';

@Injectable({ providedIn: 'root' })
export class CafeteriaService {
  private readonly base = `${environment.apiUrl}/cafeteria`;

  constructor(private http: HttpClient) {}

  // Catálogo
  listarCategorias(): Observable<CafCategoria[]> {
    return this.http.get<{ data: CafCategoria[] }>(`${this.base}/categorias`).pipe(map(({ data }) => data));
  }

  listarArticulos(): Observable<CafArticulo[]> {
    return this.http.get<{ data: CafArticulo[] }>(`${this.base}/articulos`).pipe(map(({ data }) => data));
  }

  // Clientes
  buscarClientes(termino: string): Observable<CafCliente[]> {
    return this.http.get<{ data: CafCliente[] }>(`${this.base}/clientes`, { params: { q: termino } }).pipe(map(({ data }) => data));
  }

  // Caja
  turnoActivo(): Observable<CafCaja | null> {
    return this.http.get<{ data: CafCaja | null }>(`${this.base}/caja/turno-activo`).pipe(map(({ data }) => data));
  }

  abrirCaja(montoApertura: number): Observable<CafCaja> {
    return this.http.post<{ data: CafCaja }>(`${this.base}/caja/abrir`, { montoApertura }).pipe(map(({ data }) => data));
  }

  // Ventas
  promocionesAplicables(articuloIds: number[], subtotal: number, hayCliente: boolean): Observable<CafPromocionAplicable[]> {
    return this.http.post<{ data: CafPromocionAplicable[] }>(`${this.base}/promociones/aplicables`, {
      articuloIds, subtotal, hayCliente
    }).pipe(map(({ data }) => data));
  }

  crearVenta(venta: CafNuevaVenta): Observable<CafVenta> {
    return this.http.post<{ data: CafVenta }>(`${this.base}/ventas`, venta).pipe(map(({ data }) => data));
  }

  listarPendientes(): Observable<CafVenta[]> {
    return this.http.get<{ data: CafVenta[] }>(`${this.base}/ventas/pendientes`).pipe(map(({ data }) => data));
  }

  cambiarEstado(ventaId: number, estado: CafEstadoVenta): Observable<CafVenta> {
    return this.http.patch<{ data: CafVenta }>(`${this.base}/ventas/${ventaId}/estado`, { estado }).pipe(map(({ data }) => data));
  }
}
