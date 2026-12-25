import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ContadoresMenuService } from '../../core/services/contadores-menu.service';
import { ToastService } from '../../shared/services/toast.service';

export interface AvisoAlp { tipo: 'reposicion' | 'vencido' | 'informe' | 'solicitud'; titulo: string; detalle: string; ruta: string; }

export type PermisoAlp = 'admin' | 'solicitar' | 'verInventario' | 'operar' | 'verSolicitudes' | 'verVencidos' | 'disponer' | 'cumplir' | 'importar';

export interface ContextoAlp {
  usuario: string;
  permisos: Record<PermisoAlp, boolean> & { funcion: string | null; funcion_texto: string | null };
  gestiones: number[];
  gestion: number | null;
  /** false en gestiones cerradas o anteriores: solo se consultan. */
  editable: boolean;
  avisos: AvisoAlp[];
  total_avisos: number;
  pendientes: { solicitudes: number; vencidos: number };
  hoy: string;
}

export interface ProductoAlp {
  id: number; codigo: string; nombre: string; unidad: string; partida: string; precio: number; stock_minimo: number | null;
  saldo_inicial: number; existencia: number; valor: number;
}

export interface MovimientoAlp {
  id: number; fecha: string; tipo: 'entrada' | 'salida'; cantidad: number; saldo_anterior: number; saldo_nuevo: number; referencia: string;
  observacion: string; destino: string; proveedor: string; usuario: string; lotes: string; codigo?: string; nombre?: string; unidad?: string;
}

export type Parametros = Record<string, string | number | boolean | null | undefined>;

/** Acceso al servidor de Almacenes Prueba. Añade a cada consulta la gestión elegida en la barra superior. */
@Injectable({ providedIn: 'root' })
export class AlmacenesPruebaService {
  private readonly base = `${environment.apiUrl}/almacenes-prueba`;
  private gestion: number | null = null;
  readonly contexto$ = new BehaviorSubject<ContextoAlp | null>(null);

  constructor(private http: HttpClient, private toast: ToastService, private contadores: ContadoresMenuService) {}

  get contexto(): ContextoAlp | null { return this.contexto$.value; }

  /** Vuelve a pedir permisos, gestiones y avisos. */
  async refrescar(): Promise<void> {
    const contexto = await this.get<ContextoAlp>('contexto');
    this.gestion = contexto.gestion;
    this.contexto$.next(contexto);
    this.contadores.porRuta.set({ '/almacenes-prueba/solicitudes': contexto.pendientes.solicitudes, '/almacenes-prueba/vencidos': contexto.pendientes.vencidos });
  }

  elegirGestion(anio: number | null): Promise<void> {
    this.gestion = anio;
    return this.refrescar();
  }

  get<T>(ruta: string, parametros: Parametros = {}): Promise<T> { return this.pedir<T>('GET', ruta, undefined, parametros); }
  post<T>(ruta: string, cuerpo: unknown = {}): Promise<T> { return this.pedir<T>('POST', ruta, cuerpo); }
  put<T>(ruta: string, cuerpo: unknown): Promise<T> { return this.pedir<T>('PUT', ruta, cuerpo); }
  borrar<T>(ruta: string): Promise<T> { return this.pedir<T>('DELETE', ruta); }

  private async pedir<T>(metodo: string, ruta: string, body?: unknown, parametros: Parametros = {}): Promise<T> {
    const { data } = await firstValueFrom(this.http.request<{ data: T }>(metodo, `${this.base}/${ruta}`, { body, params: this.limpiar(parametros) }));
    return data;
  }

  /** Descarga un archivo; los errores llegan como blob y se leen para mostrar su mensaje. */
  async descargar(ruta: string, nombre: string, parametros: Parametros = {}): Promise<void> {
    try {
      const blob = await firstValueFrom(this.http.get(`${this.base}/${ruta}`, { params: this.limpiar(parametros), responseType: 'blob' }));
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      const cuerpo = (err as HttpErrorResponse).error;
      const texto = cuerpo instanceof Blob ? await cuerpo.text() : '';
      let mensaje = 'No se pudo descargar el archivo.';
      try { mensaje = JSON.parse(texto).error.message; } catch { /* respuesta sin detalle */ }
      this.toast.error(mensaje);
    }
  }

  mensajeDe(err: unknown): string {
    return (err as HttpErrorResponse)?.error?.error?.message ?? 'No se pudo completar la operación. Intenta otra vez.';
  }

  avisarError(err: unknown): void { this.toast.error(this.mensajeDe(err)); }

  private limpiar(parametros: Parametros): Record<string, string | number | boolean> {
    const limpios: Record<string, string | number | boolean> = {};
    for (const [clave, valor] of Object.entries({ gestion: this.gestion, ...parametros } as Parametros)) {
      if (valor !== null && valor !== undefined && valor !== '') limpios[clave] = valor;
    }
    return limpios;
  }
}
