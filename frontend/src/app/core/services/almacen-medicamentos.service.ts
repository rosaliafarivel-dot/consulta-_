import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, Observable } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { formatDate } from '@angular/common';
import { AuthService } from './auth.service';
import { ToastService } from '../../shared/services/toast.service';
import { environment } from '../../../environments/environment';
import {
  AlmMedCierreHistorial,
  AlmMedInventarioItem,
  AlmMedLoteItem,
  AlmMedMovimientoKardex,
  AlmMedProducto,
  AlmMedProveedor,
  AlmMedReporteIngreso,
  AlmMedReporteSalida,
  AlmMedResumenMensual,
  AlmMedSolicitante,
  AlmMedUnidadDestino,
} from '../models/almacen-medicamentos.model';

@Injectable({ providedIn: 'root' })
export class AlmacenMedicamentosService {
  private readonly baseUrl = `${environment.apiUrl}/almacen-medicamentos`;

  constructor(private http: HttpClient, private auth: AuthService, private toast: ToastService) {}

  get hoy(): string {
    return formatDate(new Date(), 'yyyy-MM-dd', 'en', '-0400');
  }

  get puedeOperar(): boolean {
    const sesion = this.auth.obtenerSesion();
    return !sesion?.soloLectura && ['admin', 'encargado_inventario', 'auxiliar_inventario', 'supervisor_farmacia', 'farmaceutico']
      .includes(sesion?.rol?.rls_codigo || '');
  }

  get almacenInicial(): string {
    const sede = this.auth.obtenerEstablecimientoOperacion();
    const regional = sede?.stb_nombre.match(/regional\s+([^–-]+)/i)?.[1] || sede?.stb_departamento || 'La Paz';
    return `REGIONAL ${regional.trim().toUpperCase()}`;
  }

  private construirParams(filtros: Record<string, string | number | undefined | null>): HttpParams {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        params = params.set(k, String(v).trim());
      }
    }
    return params;
  }

  // ── Inventario y Kardex ────────────────────────────────────────────────────

  listarInventario(filtros: Record<string, string> = {}): Observable<AlmMedInventarioItem[]> {
    return this.http
      .get<{ data: AlmMedInventarioItem[] }>(`${this.baseUrl}/inventario`, { params: this.construirParams(filtros) })
      .pipe(map(({ data }) => data));
  }

  listarKardex(filtros: Record<string, string> = {}): Observable<AlmMedMovimientoKardex[]> {
    return this.http
      .get<{ data: AlmMedMovimientoKardex[] }>(`${this.baseUrl}/kardex`, { params: this.construirParams(filtros) })
      .pipe(map(({ data }) => data));
  }

  // ── Catálogos ──────────────────────────────────────────────────────────────

  listarProductos(buscar = '', limite = 100): Observable<AlmMedProducto[]> {
    return this.http
      .get<{ data: AlmMedProducto[] }>(`${this.baseUrl}/productos`, {
        params: this.construirParams({ buscar, limite }),
      })
      .pipe(map(({ data }) => data));
  }

  listarLotesPorProducto(productoId: number): Observable<AlmMedLoteItem[]> {
    return this.http
      .get<{ data: AlmMedLoteItem[] }>(`${this.baseUrl}/productos/${productoId}/lotes`)
      .pipe(map(({ data }) => data));
  }

  listarProveedores(): Observable<AlmMedProveedor[]> {
    return this.http.get<{ data: AlmMedProveedor[] }>(`${this.baseUrl}/proveedores`).pipe(map(({ data }) => data));
  }

  crearProveedor(datos: { nombre: string; telefono?: string }): Observable<AlmMedProveedor> {
    return this.http.post<{ data: AlmMedProveedor }>(`${this.baseUrl}/proveedores`, datos).pipe(map(({ data }) => data));
  }

  listarUnidadesDestino(): Observable<AlmMedUnidadDestino[]> {
    return this.http.get<{ data: AlmMedUnidadDestino[] }>(`${this.baseUrl}/unidades-destino`).pipe(map(({ data }) => data));
  }

  listarSolicitantes(): Observable<AlmMedSolicitante[]> {
    return this.http.get<{ data: AlmMedSolicitante[] }>(`${this.baseUrl}/solicitantes`).pipe(map(({ data }) => data));
  }

  crearSolicitante(datos: { nombre: string; cargo?: string }): Observable<AlmMedSolicitante> {
    return this.http.post<{ data: AlmMedSolicitante }>(`${this.baseUrl}/solicitantes`, datos).pipe(map(({ data }) => data));
  }

  // ── Ingresos ───────────────────────────────────────────────────────────────

  siguienteNumeroIngreso(fecha?: string, tipo = ''): Observable<{ numeroNota: string; correlativo: number; gestion: number }> {
    return this.http
      .get<{ data: { numeroNota: string; correlativo: number; gestion: number } }>(
        `${this.baseUrl}/ingresos/siguiente-numero`,
        { params: this.construirParams({ fecha, tipo }) },
      )
      .pipe(map(({ data }) => data));
  }

  obtenerIngreso(id: number): Observable<any> {
    return this.http.get<{ data: any }>(`${this.baseUrl}/ingresos/${id}`).pipe(map(({ data }) => data));
  }

  crearIngreso(payload: any): Observable<any> {
    return this.http.post<{ data: any }>(`${this.baseUrl}/ingresos`, payload).pipe(map(({ data }) => data));
  }

  actualizarIngreso(id: number, payload: any): Observable<any> {
    return this.http.put<{ data: any }>(`${this.baseUrl}/ingresos/${id}`, payload).pipe(map(({ data }) => data));
  }

  // ── Salidas ────────────────────────────────────────────────────────────────

  siguienteNumeroSalida(fecha?: string): Observable<{ numeroSalida: number; periodo: string }> {
    return this.http
      .get<{ data: { numeroSalida: number; periodo: string } }>(`${this.baseUrl}/salidas/siguiente-numero`, {
        params: this.construirParams({ fecha }),
      })
      .pipe(map(({ data }) => data));
  }

  obtenerSalida(id: number): Observable<any> {
    return this.http.get<{ data: any }>(`${this.baseUrl}/salidas/${id}`).pipe(map(({ data }) => data));
  }

  crearSalida(payload: any): Observable<any> {
    return this.http.post<{ data: any }>(`${this.baseUrl}/salidas`, payload).pipe(map(({ data }) => data));
  }

  actualizarSalida(id: number, payload: any): Observable<any> {
    return this.http.put<{ data: any }>(`${this.baseUrl}/salidas/${id}`, payload).pipe(map(({ data }) => data));
  }

  // ── Reembolsos ─────────────────────────────────────────────────────────────

  procesarReembolso(payload: any): Observable<{ ingreso: any; salida: any }> {
    return this.http
      .post<{ data: { ingreso: any; salida: any } }>(`${this.baseUrl}/reembolsos`, payload)
      .pipe(map(({ data }) => data));
  }

  obtenerReembolso(ingresoId: number): Observable<{ ingreso: any; salida: any }> {
    return this.http
      .get<{ data: { ingreso: any; salida: any } }>(`${this.baseUrl}/reembolsos/${ingresoId}`)
      .pipe(map(({ data }) => data));
  }

  // ── Reportes y Cierre Mensual ──────────────────────────────────────────────

  listarReporteIngresos(buscar = ''): Observable<AlmMedReporteIngreso[]> {
    return this.http
      .get<{ data: AlmMedReporteIngreso[] }>(`${this.baseUrl}/reportes/ingresos`, {
        params: this.construirParams({ buscar }),
      })
      .pipe(map(({ data }) => data));
  }

  listarReporteSalidas(buscar = ''): Observable<AlmMedReporteSalida[]> {
    return this.http
      .get<{ data: AlmMedReporteSalida[] }>(`${this.baseUrl}/reportes/salidas`, {
        params: this.construirParams({ buscar }),
      })
      .pipe(map(({ data }) => data));
  }

  obtenerResumenMensual(periodo: string, almacen = this.almacenInicial): Observable<AlmMedResumenMensual> {
    return this.http
      .get<{ data: AlmMedResumenMensual }>(`${this.baseUrl}/resumen-mensual`, {
        params: this.construirParams({ periodo, almacen }),
      })
      .pipe(map(({ data }) => data));
  }

  listarCierresMensuales(): Observable<AlmMedCierreHistorial[]> {
    return this.http
      .get<{ data: AlmMedCierreHistorial[] }>(`${this.baseUrl}/cierres-mensuales`)
      .pipe(map(({ data }) => data));
  }

  congelarCierreMensual(payload: { periodo: string; almacen?: string; observacion?: string }): Observable<any> {
    return this.http
      .post<{ data: any }>(`${this.baseUrl}/resumen-mensual/cerrar`, payload)
      .pipe(map(({ data }) => data));
  }

  // ── Descarga de archivos PDF / Excel con Bearer JWT (blob) ─────────────────

  descargarArchivo(rutaRelativa: string, filtros: Record<string, string> = {}): Observable<Blob> {
    return this.http.get(`${this.baseUrl}${rutaRelativa}`, {
      params: this.construirParams(filtros),
      responseType: 'blob',
    }).pipe(catchError(() => {
      this.toast.error('No se pudo descargar el documento. Vuelve a intentarlo.');
      return EMPTY;
    }));
  }

  guardarBlob(blob: Blob, nombreArchivo: string): void {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
