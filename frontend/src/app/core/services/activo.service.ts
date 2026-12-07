import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, Observable } from 'rxjs';
import { expand, map, toArray } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  ActivoCatalogo, ActivoCatalogoItem, ActivoFoto, ActivoCustodio, ActivoDetalle, ActivoConDevolucion, ActivoFijo, ActivoFiltros,
  ActivoNuevo, ActivoPagina, ActivoReporteArea, ActivoResumen, ActivoSalida, NombreCatalogo,
  ResultadoAsignacionMultiple, TipoAsignacion, MotivoSalida
} from '../models/activo.model';

@Injectable({ providedIn: 'root' })
export class ActivoService {
  asignablesSeleccionados: ActivoFijo[] = [];
  private base = `${environment.apiUrl}/activos`;

  constructor(private http: HttpClient) {}

  private get<T>(ruta: string, params?: HttpParams): Observable<T> {
    return this.http.get<{ data: T }>(`${this.base}${ruta}`, { params }).pipe(map(r => r.data));
  }

  private post<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.post<{ data: T }>(`${this.base}${ruta}`, cuerpo).pipe(map(r => r.data));
  }

  private put<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.put<{ data: T }>(`${this.base}${ruta}`, cuerpo).pipe(map(r => r.data));
  }

  private paramsDe(filtros: ActivoFiltros): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (v === undefined || v === null || v === '' || v === false) continue;
      p = p.set(k, v === true ? '1' : String(v));
    }
    return p;
  }

  // ── Catálogos y resumen ─────────────────────────────────────
  obtenerCatalogo(): Observable<ActivoCatalogo> { return this.get('/catalogo'); }
  obtenerResumen(): Observable<ActivoResumen> { return this.get('/resumen'); }
  reportePorArea(): Observable<ActivoReporteArea[]> { return this.get('/reportes/por-area'); }

  crearCatalogo(nombre: NombreCatalogo, datos: Partial<ActivoCatalogoItem>): Observable<ActivoCatalogoItem> {
    return this.post(`/${nombre}`, datos);
  }
  actualizarCatalogo(nombre: NombreCatalogo, id: number, datos: Partial<ActivoCatalogoItem>): Observable<ActivoCatalogoItem> {
    return this.put(`/${nombre}/${id}`, datos);
  }
  eliminarCatalogo(nombre: NombreCatalogo, id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${nombre}/${id}`);
  }

  // ── Custodios ───────────────────────────────────────────────
  listarCustodios(filtros: { q?: string; areaId?: number | null; incluirInactivos?: boolean } = {}): Observable<ActivoCustodio[]> {
    return this.get('/custodios', this.paramsDe(filtros as ActivoFiltros));
  }
  crearCustodio(datos: Partial<ActivoCustodio>): Observable<ActivoCustodio> { return this.post('/custodios', datos); }
  actualizarCustodio(id: number, datos: Partial<ActivoCustodio>): Observable<ActivoCustodio> { return this.put(`/custodios/${id}`, datos); }
  eliminarCustodio(id: number): Observable<{ eliminado: boolean; desactivado: boolean }> {
    return this.http.delete<{ data: { eliminado: boolean; desactivado: boolean } }>(`${this.base}/custodios/${id}`).pipe(map(r => r.data));
  }

  // ── Activos ─────────────────────────────────────────────────
  listar(filtros: ActivoFiltros = {}): Observable<ActivoPagina<ActivoFijo>> {
    return this.get('/', this.paramsDe(filtros));
  }

  /** Los informes abarcan el resultado completo, aunque la API limite cada página a 200. */
  listarTodos(filtros: ActivoFiltros, propios = false): Observable<ActivoFijo[]> {
    const consulta = { ...filtros, porPagina: 200 };
    const leer = (pagina: number): Observable<ActivoPagina<ActivoFijo>> =>
      propios ? this.misActivos({ ...consulta, pagina }) : this.listar({ ...consulta, pagina });
    return leer(1).pipe(
      expand(r => r.items.length && r.pagina * r.porPagina < r.total ? leer(r.pagina + 1) : EMPTY),
      toArray(),
      map(paginas => {
        const items: ActivoFijo[] = [];
        for (const pagina of paginas) items.push(...pagina.items);
        if (paginas.some(r => r.total !== items.length) || new Set(items.map(a => a.id)).size !== items.length) {
          throw new Error('El inventario cambió durante la consulta. Vuelve a generar el informe.');
        }
        return items;
      })
    );
  }
  misActivos(filtros: ActivoFiltros = {}): Observable<ActivoPagina<ActivoFijo> & { custodio: ActivoCustodio | null }> {
    return this.get('/mis-activos', this.paramsDe(filtros));
  }
  obtener(id: number): Observable<ActivoDetalle> { return this.get(`/${id}`); }
  crear(datos: ActivoNuevo): Observable<{ activo: ActivoFijo; advertencia: string | null }> { return this.post('/', datos); }
  actualizar(id: number, datos: Partial<ActivoNuevo>): Observable<ActivoFijo> { return this.put(`/${id}`, datos); }
  eliminar(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/${id}`); }

  asignar(id: number, datos: { custodioId: number; tipo: TipoAsignacion; observaciones?: string }): Observable<ActivoConDevolucion> {
    return this.post(`/${id}/asignar`, datos);
  }
  /** Devuelve el activo al encargado de Activos Fijos (queda DEVUELTO, a la espera de otra asignación). */
  devolver(id: number, datos: { observaciones?: string; encargadoId?: number } = {}): Observable<ActivoConDevolucion> {
    return this.post(`/${id}/devolver`, datos);
  }
  asignarMultiple(datos: { activoIds: number[]; custodioId: number; tipo: TipoAsignacion; observaciones?: string }): Observable<ResultadoAsignacionMultiple> {
    return this.post('/asignar-multiple', datos);
  }

  darDeBaja(id: number, motivo?: string): Observable<ActivoFijo> { return this.post(`/${id}/baja`, { motivo }); }

  // ── Fotos ───────────────────────────────────────────────────
  listarFotos(activoId: number): Observable<ActivoFoto[]> { return this.get(`/${activoId}/fotos`); }

  subirFoto(activoId: number, archivo: File): Observable<ActivoFoto> {
    const datos = new FormData();
    datos.append('file', archivo, archivo.name);
    return this.post(`/${activoId}/fotos`, datos);
  }

  eliminarFoto(fotoId: number): Observable<void> { return this.http.delete<void>(`${this.base}/fotos/${fotoId}`); }

  /** La imagen exige sesión, así que no sirve un <img src>: se pide con el token y se muestra como blob. */
  fotoBlob(fotoId: number): Observable<Blob> {
    return this.http.get(`${this.base}/fotos/${fotoId}`, { responseType: 'blob' });
  }

  // ── Salidas ─────────────────────────────────────────────────
  listarSalidas(estado: 'abiertas' | 'cerradas' | 'vencidas' | 'todas' = 'abiertas', filtros: ActivoFiltros = {}): Observable<{ items: ActivoSalida[]; total: number }> {
    return this.get('/salidas', this.paramsDe({ ...filtros, estado }));
  }
  registrarSalida(id: number, datos: { motivo: MotivoSalida; destino: string; fechaRetornoEstimada?: string | null; observaciones?: string }): Observable<ActivoSalida> {
    return this.post(`/${id}/salidas`, datos);
  }
  registrarRetorno(salidaId: number): Observable<ActivoSalida> { return this.post(`/salidas/${salidaId}/retorno`, {}); }
}
