import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ToastService } from '../../shared/services/toast.service';

export type PermisoMdt = 'admin' | 'ver' | 'programar' | 'fichas' | 'signos' | 'revisar' | 'clinico' | 'recepcion' | 'laboratorio' | 'radiologia' | 'reportes';
export interface ContextoMdt { usuario: string; permisos: Record<PermisoMdt, boolean> & { funcion: string | null }; hoy: string; }

export interface FilaExamen {
  id: number; tipo: string; nombre: string; nro_recibo: string; nro_sigep: string; empresa: string; fecha_solicitud: string; fecha_programada: string;
  fecha_revision: string | null; ficha: number; hora: string; laboratorio: boolean; rayos_x: boolean; reprogramado: boolean; anulado: boolean; tipo_texto?: string;
  matricula: string; revisado: boolean; con_signos: boolean; con_certificado: boolean;
}

export interface ConfiguracionMdt {
  dir_medicina: string; horario_revision: string; dir_laboratorio: string; tel_laboratorio: string; horario_laboratorio: string;
  dir_rayos_x: string; tel_rayos_x: string; horario_rayos_x: string; nombre_encargado: string; cargo_encargado: string;
}

export interface Examen extends FilaExamen {
  apellido_paterno: string; apellido_materno: string; nombres: string; sexo: 'M' | 'F'; fecha_nacimiento: string; edad: number; posible_embarazo: boolean;
  empresa_id: number; fecha_ingreso: string; telefono: string; telefono_encargado: string; fecha_caducidad: string | null; observaciones: string;
  motivo_cambio: string; modificado_por: string | null; modificado_en: string | null; motivo_anulacion: string; anulado_por: string | null; anulado_en: string | null;
  creado_por: string; creado_en: string; configuracion: ConfiguracionMdt; matricula_programador: string;
  nro_historia: string; lab_hemograma: boolean; lab_glicemia: boolean; lab_creatinina: boolean; lab_ego: boolean; lab_perfil_lipidico: boolean; lab_otro: string;
  interconsulta: boolean; especialidad: string; grupo_sanguineo: string; atencion: { fecha: string; medico: string; ficha: number } | null;
}

export interface Lista<T> { total: number; pagina: number; paginas: number; filas: T[]; }

/** La persona, tal como se muestra en fichas, signos, informes y certificados. */
export interface Paciente {
  id: number; tipo: string; tipo_texto: string; nombre: string; sexo: 'M' | 'F'; fecha_nacimiento: string; edad: number; empresa: string; matricula: string; telefono: string;
  nro_recibo: string; nro_sigep: string; laboratorio: boolean; rayos_x: boolean; posible_embarazo: boolean;
}

export interface Turno {
  id: number; ficha: number; ultima_ficha?: number; tipo: string; fecha: string; medico_id: number; medico: string; motivo: string; completado: boolean; ausente: boolean; derivado: boolean;
  observacion: string; revisado_en: string | null; paciente: Paciente; signos?: boolean; estado_laboratorio?: string; estado_rayos_x?: string;
}

export interface Campo {
  clave: string; etiqueta: string; tipo: 'texto' | 'area' | 'lista' | 'fecha'; max?: number; opciones?: [string, string][]; sugerencias?: string[];
  unidad?: string; referencia?: string; minimo?: number; maximo?: number;
}
export interface Seccion { titulo: string; clave?: string; campos: Campo[]; }
export type Datos = Record<string, any>;

export interface Informe {
  id: number | null; clase: 'LAB' | 'HEMO' | 'RX'; fecha_estudio: string; codigo: string; datos: Datos; informado_por?: string; recibido: boolean; recibido_por?: string | null; recibido_en?: string | null; sin_informe?: boolean;
}
export interface InformeAbierto { paciente: Paciente; secciones: Seccion[]; radiologos: { id: number; nombre: string }[]; informe: Informe; }

export interface Signos {
  peso: number; talla: number; imc: number; sistolica: number; diastolica: number; cardiaca: number; respiratoria: number; temperatura: number; saturacion: number;
  estado_civil: string; estado_civil_texto: string; cargo: string; observaciones: string; registrado_por: string; fecha: string;
  valoracion: Record<string, { nivel: 'normal' | 'regular' | 'critico'; texto: string }>;
}

export interface Diagnostico { id: number | null; codigo: string; descripcion: string; observacion: string; }
export interface Certificado {
  paciente: Paciente & { tipo_solicitud: 'INVALIDEZ' | 'PUESTO' | null; fecha_solicitud: string }; signos: Signos | null; informes: Partial<Record<'LAB' | 'HEMO' | 'RX', Informe>>;
  secciones: Seccion[]; laboral: { columnas: [string, string, number][]; riesgos: [string, string][] }; conclusiones: [string, string][];
  editable: boolean; motivo_bloqueo: string; guardado: boolean;
  documento: {
    medico: string; especialidad: string; matricula: string; fecha_examen: string; conclusion: string; datos: Datos; laborales: Datos[]; diagnosticos: Diagnostico[]; finalizado: boolean; finalizado_en: string | null;
  };
}

export type Celda = string | number;
export interface SeccionReporte { titulo?: string; columnas: string[]; filas: Celda[][]; pie?: Celda[]; total?: string; vacio?: string; barras?: number; }
export interface Reporte {
  titulo: string; horizontal?: boolean; datos: [string, string][]; secciones: SeccionReporte[]; firma?: { nombre: string; cargo: string }; nota?: string; generado_por: string; generado_en: string;
}

export type Parametros = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class MedicinaTrabajoService {
  private readonly base = `${environment.apiUrl}/medicina-trabajo`;
  readonly contexto$ = new BehaviorSubject<ContextoMdt | null>(null);

  constructor(private http: HttpClient, private toast: ToastService) {}

  get contexto(): ContextoMdt | null { return this.contexto$.value; }

  async refrescar(): Promise<void> { this.contexto$.next(await this.get<ContextoMdt>('contexto')); }

  get<T>(ruta: string, parametros: Parametros = {}): Promise<T> { return this.pedir<T>('GET', ruta, undefined, parametros); }
  post<T>(ruta: string, cuerpo: unknown = {}): Promise<T> { return this.pedir<T>('POST', ruta, cuerpo); }
  put<T>(ruta: string, cuerpo: unknown): Promise<T> { return this.pedir<T>('PUT', ruta, cuerpo); }
  borrar<T>(ruta: string): Promise<T> { return this.pedir<T>('DELETE', ruta); }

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
      let mensaje = 'No se pudo descargar el archivo.';
      try { mensaje = JSON.parse(cuerpo instanceof Blob ? await cuerpo.text() : '').error.message; } catch { /* respuesta sin detalle */ }
      this.toast.error(mensaje);
    }
  }

  mensajeDe(err: unknown): string {
    return (err as HttpErrorResponse)?.error?.error?.message ?? 'No se pudo completar la operación. Intenta otra vez.';
  }

  avisarError(err: unknown): void { this.toast.error(this.mensajeDe(err)); }

  private async pedir<T>(metodo: string, ruta: string, body?: unknown, parametros: Parametros = {}): Promise<T> {
    const { data } = await firstValueFrom(this.http.request<{ data: T }>(metodo, `${this.base}/${ruta}`, { body, params: this.limpiar(parametros) }));
    return data;
  }

  /** Quita los filtros vacíos. */
  private limpiar(parametros: Parametros): Record<string, string | number | boolean> {
    const params: Record<string, string | number | boolean> = {};
    for (const [clave, valor] of Object.entries(parametros)) if (valor !== null && valor !== undefined && valor !== '') params[clave] = valor;
    return params;
  }
}
