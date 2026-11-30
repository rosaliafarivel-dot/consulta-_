import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  Almacen,
  IngresoCabecera, IngresoDetalle,
  RemisionCabecera, RemisionDetalle,
  LoteAlmacen, ResumenStock, ReporteVencimientos, Kardex,
  Transferencia, TransferenciaCabecera, Proveedor,
  EstadoTransferencia, MotivoBaja, Baja, BajaCabecera, StockMinimo, FilaReposicion,
  EstadoInventario, InventarioFisico, InventarioFisicoCabecera, ConsultaCodigo,
  PaginaBitacora, FiltrosBitacoraDisponibles
} from '../models/almacen.model';

@Injectable({ providedIn: 'root' })
export class AlmacenService {
  constructor(private http: HttpClient) {}

  listarAlmacenes(): Observable<Almacen[]> {
    return this.listarTodos().pipe(
      map(lista => lista.filter(a => a.alm_activo))
    );
  }

  listarTodos(soloEnfermeria = false): Observable<Almacen[]> {
    const ruta = soloEnfermeria ? '/enfermeria/almacenes' : '/almacenes';
    return this.http.get<{ data: Almacen[] }>(`${environment.apiUrl}${ruta}`).pipe(
      map(({ data }) => data)
    );
  }

  crearAlmacen(datos: Omit<Almacen, 'alm_id'>, soloEnfermeria = false): Observable<Almacen> {
    const ruta = soloEnfermeria ? '/enfermeria/almacenes' : '/almacenes';
    return this.http.post<{ data: Almacen }>(`${environment.apiUrl}${ruta}`, datos).pipe(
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

  // ── Stock por lote ────────────────────────────────────────────
  listarStock(filtros: { almacenId?: number; medicamentoId?: number; q?: string; agotados?: boolean } = {}): Observable<LoteAlmacen[]> {
    const params = this.params({ almacenId: filtros.almacenId, medicamentoId: filtros.medicamentoId, q: filtros.q, agotados: filtros.agotados ? 1 : undefined });
    return this.http.get<{ data: LoteAlmacen[] }>(`${environment.apiUrl}/almacenes/stock`, { params }).pipe(map(({ data }) => data));
  }

  resumenStock(almacenId?: number): Observable<ResumenStock> {
    return this.http.get<{ data: ResumenStock }>(`${environment.apiUrl}/almacenes/stock/resumen`, { params: this.params({ almacenId }) }).pipe(map(({ data }) => data));
  }

  reporteVencimientos(dias = 90, almacenId?: number): Observable<ReporteVencimientos> {
    return this.http.get<{ data: ReporteVencimientos }>(`${environment.apiUrl}/almacenes/stock/vencimientos`, { params: this.params({ dias, almacenId }) }).pipe(map(({ data }) => data));
  }

  kardex(medicamentoId: number, filtros: { almacenId?: number; desde?: string; hasta?: string } = {}): Observable<Kardex> {
    return this.http.get<{ data: Kardex }>(`${environment.apiUrl}/almacenes/stock/kardex`, { params: this.params({ medicamentoId, ...filtros }) }).pipe(map(({ data }) => data));
  }

  ajustarLote(datos: { lta_id: number; delta: number; motivo: string }): Observable<LoteAlmacen> {
    return this.http.post<{ data: LoteAlmacen }>(`${environment.apiUrl}/almacenes/stock/ajustes`, datos).pipe(map(({ data }) => data));
  }

  /** Busca por contenido de etiqueta QR (LOTE:<id>), código de lote o código de medicamento. */
  buscarPorCodigo(codigo: string, almacenId?: number): Observable<ConsultaCodigo> {
    return this.http.get<{ data: ConsultaCodigo }>(`${environment.apiUrl}/almacenes/stock/buscar`, { params: this.params({ codigo, almacenId }) }).pipe(map(({ data }) => data));
  }

  // ── Transferencias entre almacenes ────────────────────────────
  listarTransferencias(filtros: { almacenId?: number; desde?: string; hasta?: string; estado?: EstadoTransferencia } = {}): Observable<TransferenciaCabecera[]> {
    return this.http.get<{ data: TransferenciaCabecera[] }>(`${environment.apiUrl}/almacenes/transferencias`, { params: this.params(filtros) }).pipe(map(({ data }) => data));
  }

  obtenerTransferencia(id: number): Observable<Transferencia> {
    return this.http.get<{ data: Transferencia }>(`${environment.apiUrl}/almacenes/transferencias/${id}`).pipe(map(({ data }) => data));
  }

  crearTransferencia(datos: {
    trc_almacen_origen_id: number;
    trc_almacen_destino_id: number;
    trc_observaciones?: string;
    trc_directa?: boolean;
    items: { trt_medicamento_id: number; trt_cantidad: number }[];
  }): Observable<Transferencia> {
    return this.http.post<{ data: Transferencia }>(`${environment.apiUrl}/almacenes/transferencias`, datos).pipe(map(({ data }) => data));
  }

  despacharTransferencia(id: number): Observable<Transferencia> {
    return this.http.post<{ data: Transferencia }>(`${environment.apiUrl}/almacenes/transferencias/${id}/despachar`, {}).pipe(map(({ data }) => data));
  }

  /** `items` opcional: cantidades recibidas por línea; las no listadas se reciben completas. */
  recibirTransferencia(id: number, items?: { trt_id: number; cantidad: number }[]): Observable<Transferencia> {
    return this.http.post<{ data: Transferencia }>(`${environment.apiUrl}/almacenes/transferencias/${id}/recibir`, { items }).pipe(map(({ data }) => data));
  }

  anularTransferencia(id: number, motivo: string): Observable<Transferencia> {
    return this.http.post<{ data: Transferencia }>(`${environment.apiUrl}/almacenes/transferencias/${id}/anular`, { motivo }).pipe(map(({ data }) => data));
  }

  // ── Bajas de stock ────────────────────────────────────────────
  motivosBaja(): Observable<MotivoBaja[]> {
    return this.http.get<{ data: MotivoBaja[] }>(`${environment.apiUrl}/almacenes/bajas/motivos`).pipe(map(({ data }) => data));
  }

  listarBajas(filtros: { almacenId?: number; motivo?: string; desde?: string; hasta?: string } = {}): Observable<BajaCabecera[]> {
    return this.http.get<{ data: BajaCabecera[] }>(`${environment.apiUrl}/almacenes/bajas`, { params: this.params(filtros) }).pipe(map(({ data }) => data));
  }

  obtenerBaja(id: number): Observable<Baja> {
    return this.http.get<{ data: Baja }>(`${environment.apiUrl}/almacenes/bajas/${id}`).pipe(map(({ data }) => data));
  }

  crearBaja(datos: {
    baj_almacen_id: number;
    baj_motivo?: string;
    baj_observaciones?: string;
    baj_incluir_vencidos?: boolean;
    items?: { bjd_lote_id: number; bjd_cantidad: number }[];
  }): Observable<Baja> {
    return this.http.post<{ data: Baja }>(`${environment.apiUrl}/almacenes/bajas`, datos).pipe(map(({ data }) => data));
  }

  // ── Stock mínimo y reposición ─────────────────────────────────
  listarMinimos(almacenId?: number): Observable<StockMinimo[]> {
    return this.http.get<{ data: StockMinimo[] }>(`${environment.apiUrl}/almacenes/stock/minimos`, { params: this.params({ almacenId }) }).pipe(map(({ data }) => data));
  }

  guardarMinimo(datos: { smn_almacen_id: number; smn_medicamento_id: number; smn_minimo: number; smn_maximo?: number | null }): Observable<StockMinimo> {
    return this.http.put<{ data: StockMinimo }>(`${environment.apiUrl}/almacenes/stock/minimos`, datos).pipe(map(({ data }) => data));
  }

  eliminarMinimo(id: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/almacenes/stock/minimos/${id}`);
  }

  reposicion(almacenId?: number): Observable<FilaReposicion[]> {
    return this.http.get<{ data: FilaReposicion[] }>(`${environment.apiUrl}/almacenes/stock/reposicion`, { params: this.params({ almacenId }) }).pipe(map(({ data }) => data));
  }

  // ── Inventario físico ─────────────────────────────────────────
  listarInventarios(filtros: { almacenId?: number; estado?: EstadoInventario; periodoMes?: string } = {}): Observable<InventarioFisicoCabecera[]> {
    return this.http.get<{ data: InventarioFisicoCabecera[] }>(`${environment.apiUrl}/almacenes/inventarios`, { params: this.params(filtros) }).pipe(map(({ data }) => data));
  }

  programarInventarioMensual(datos: { almacenId: number; periodoMes: string; fechaProgramada: string; ciego?: boolean; observaciones?: string }): Observable<InventarioFisico> {
    return this.http.post<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/mensual`, datos).pipe(map(({ data }) => data));
  }

  iniciarInventarioProgramado(id: number): Observable<InventarioFisico> {
    return this.http.post<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/${id}/iniciar`, {}).pipe(map(({ data }) => data));
  }

  obtenerInventario(id: number): Observable<InventarioFisico> {
    return this.http.get<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/${id}`).pipe(map(({ data }) => data));
  }

  abrirInventario(datos: { ifc_almacen_id: number; ifc_medicamento_id?: number; ifc_ciego?: boolean; ifc_observaciones?: string }): Observable<InventarioFisico> {
    return this.http.post<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios`, datos).pipe(map(({ data }) => data));
  }

  guardarConteos(id: number, items: { ifd_id: number; cantidad: number | null; observaciones?: string }[]): Observable<InventarioFisico> {
    return this.http.put<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/${id}/conteos`, { items }).pipe(map(({ data }) => data));
  }

  cerrarInventario(id: number): Observable<InventarioFisico> {
    return this.http.post<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/${id}/cerrar`, {}).pipe(map(({ data }) => data));
  }

  anularInventario(id: number, motivo: string): Observable<InventarioFisico> {
    return this.http.post<{ data: InventarioFisico }>(`${environment.apiUrl}/almacenes/inventarios/${id}/anular`, { motivo }).pipe(map(({ data }) => data));
  }

  // ── Bitácora ──────────────────────────────────────────────────
  listarBitacora(filtros: {
    desde?: string; hasta?: string; usuario?: string; accion?: string; entidad?: string; entidadId?: number;
    almacenId?: number; documento?: string; origen?: string; q?: string; pagina?: number; tamano?: number;
  } = {}): Observable<PaginaBitacora> {
    return this.http.get<PaginaBitacora>(`${environment.apiUrl}/almacenes/bitacora`, { params: this.params(filtros) });
  }

  filtrosBitacora(): Observable<FiltrosBitacoraDisponibles> {
    return this.http.get<{ data: FiltrosBitacoraDisponibles }>(`${environment.apiUrl}/almacenes/bitacora/filtros`).pipe(map(({ data }) => data));
  }

  // ── Proveedores ───────────────────────────────────────────────
  listarProveedores(incluirInactivos = false): Observable<Proveedor[]> {
    return this.http.get<{ data: Proveedor[] }>(`${environment.apiUrl}/almacenes/proveedores`, { params: this.params({ inactivos: incluirInactivos ? 1 : undefined }) }).pipe(map(({ data }) => data));
  }

  crearProveedor(datos: Omit<Proveedor, 'prv_id' | 'prv_activo'>): Observable<Proveedor> {
    return this.http.post<{ data: Proveedor }>(`${environment.apiUrl}/almacenes/proveedores`, datos).pipe(map(({ data }) => data));
  }

  actualizarProveedor(id: number, datos: Partial<Omit<Proveedor, 'prv_id'>>): Observable<Proveedor> {
    return this.http.put<{ data: Proveedor }>(`${environment.apiUrl}/almacenes/proveedores/${id}`, datos).pipe(map(({ data }) => data));
  }

  /** Arma HttpParams omitiendo los valores vacíos. */
  private params(valores: Record<string, string | number | undefined | null>): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(valores)) {
      if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    }
    return p;
  }
}
