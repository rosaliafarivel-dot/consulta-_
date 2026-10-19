import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  Almacen,
  IngresoCabecera, IngresoDetalle,
  RemisionCabecera, RemisionDetalle
} from '../models/almacen.model';

@Injectable({ providedIn: 'root' })
export class AlmacenService {
  constructor(private http: HttpClient) {}

  listarAlmacenes(): Observable<Almacen[]> {
    return this.listarTodos().pipe(
      map(lista => lista.filter(a => a.alm_activo))
    );
  }

  listarTodos(): Observable<Almacen[]> {
    return this.http.get<{ data: Almacen[] }>(`${environment.apiUrl}/almacenes`).pipe(
      map(({ data }) => data)
    );
  }

  crearAlmacen(datos: Omit<Almacen, 'alm_id'>): Observable<Almacen> {
    return this.http.post<{ data: Almacen }>(`${environment.apiUrl}/almacenes`, datos).pipe(
      map(({ data }) => data)
    );
  }

  obtenerReporte(): Observable<any> {
    return this.http.get<{ data: any }>(`${environment.apiUrl}/almacenes/reportes`).pipe(
      map(({ data }) => data)
    );
  }

  // ── Ingresos ──────────────────────────────────────────────────
  listarIngresosCabecera(): Observable<IngresoCabecera[]> {
    return this.http.get<{ data: IngresoCabecera[] }>(`${environment.apiUrl}/almacenes/ingresos`).pipe(
      map(({ data }) => data)
    );
  }

  listarIngresosDetalle(): Observable<IngresoDetalle[]> {
    return this.http.get<{ data: IngresoDetalle[] }>(`${environment.apiUrl}/almacenes/ingresos/detalle`).pipe(
      map(({ data }) => data)
    );
  }

  detallesPorIngreso(cabeceraId: number): Observable<IngresoDetalle[]> {
    return this.listarIngresosDetalle().pipe(
      map(lista => lista.filter(d => d.igd_cabecera_id === cabeceraId))
    );
  }

  crearIngreso(datos: {
    igc_almacen_id: number;
    igc_tipo: string;
    igc_fecha?: string;
    igc_proveedor?: string;
    igc_observaciones?: string;
    items: Omit<IngresoDetalle, 'igd_id' | 'igd_cabecera_id'>[];
  }): Observable<IngresoCabecera> {
    return this.http.post<{ data: IngresoCabecera }>(`${environment.apiUrl}/almacenes/ingresos`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEstadoIngreso(id: number, estado: IngresoCabecera['igc_estado']): Observable<IngresoCabecera> {
    return this.http.patch<{ data: IngresoCabecera }>(`${environment.apiUrl}/almacenes/ingresos/${id}/estado`, { estado }).pipe(
      map(({ data }) => data)
    );
  }

  agregarDetalleIngreso(cabeceraId: number, item: Omit<IngresoDetalle, 'igd_id' | 'igd_cabecera_id'>): Observable<IngresoDetalle> {
    return this.http.post<{ data: IngresoDetalle }>(`${environment.apiUrl}/almacenes/ingresos/${cabeceraId}/detalle`, item).pipe(
      map(({ data }) => data)
    );
  }

  eliminarDetalleIngreso(detalleId: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/almacenes/ingresos/detalle/${detalleId}`);
  }

  // ── Remisiones ────────────────────────────────────────────────
  listarRemisionesCabecera(): Observable<RemisionCabecera[]> {
    return this.http.get<{ data: RemisionCabecera[] }>(`${environment.apiUrl}/almacenes/remisiones`).pipe(
      map(({ data }) => data)
    );
  }

  listarRemisionesDetalle(): Observable<RemisionDetalle[]> {
    return this.http.get<{ data: RemisionDetalle[] }>(`${environment.apiUrl}/almacenes/remisiones/detalle`).pipe(
      map(({ data }) => data)
    );
  }

  detallesPorRemision(cabeceraId: number): Observable<RemisionDetalle[]> {
    return this.listarRemisionesDetalle().pipe(
      map(lista => lista.filter(d => d.rmd_cabecera_id === cabeceraId))
    );
  }

  crearRemision(datos: {
    rmc_almacen_id: number;
    rmc_tipo: string;
    rmc_fecha?: string;
    rmc_destino?: string;
    rmc_farmacia_destino_id?: number | null;
    rmc_observaciones?: string;
    items: Omit<RemisionDetalle, 'rmd_id' | 'rmd_cabecera_id'>[];
  }): Observable<RemisionCabecera> {
    return this.http.post<{ data: RemisionCabecera }>(`${environment.apiUrl}/almacenes/remisiones`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEstadoRemision(id: number, estado: RemisionCabecera['rmc_estado']): Observable<RemisionCabecera> {
    return this.http.patch<{ data: RemisionCabecera }>(`${environment.apiUrl}/almacenes/remisiones/${id}/estado`, { estado }).pipe(
      map(({ data }) => data)
    );
  }

  agregarDetalleRemision(cabeceraId: number, item: Omit<RemisionDetalle, 'rmd_id' | 'rmd_cabecera_id'>): Observable<RemisionDetalle> {
    return this.http.post<{ data: RemisionDetalle }>(`${environment.apiUrl}/almacenes/remisiones/${cabeceraId}/detalle`, item).pipe(
      map(({ data }) => data)
    );
  }

  eliminarDetalleRemision(detalleId: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/almacenes/remisiones/detalle/${detalleId}`);
  }
}
