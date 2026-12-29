import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { EMPTY, Observable, merge, timer } from 'rxjs';
import { map } from 'rxjs/operators';
import { io } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { ItemMenu } from '../../core/models/modulo.model';
import { AuthService } from '../../core/services/auth.service';
import { NotaConsulta } from '../../core/services/clinico.service';

export interface TurnoFichaje {
  id: number;
  personaId: number;
  fecha: string;
  hora: string;
  fichajeEstado: 'ESPERA_SIGNOS' | 'ESPERA_CONSULTORIO' | 'EN_CONSULTA' | 'FINALIZADA' | null;
  especialidad: { nombre: string; codigo: string | null };
  persona: { nombres: string; primerApellido: string; segundoApellido: string | null };
  medico: { nombre: string; apellidoPaterno: string };
  consultorio: { nombre: string };
}

export interface LlamadoFichaje {
  id: number;
  reservaId: number;
  destino: string;
  creadoEn: string;
}

export interface SolicitudExtra {
  id: number;
  hora: string;
  motivo: string;
  estado: 'PENDIENTE' | 'AUTORIZADA' | 'RECHAZADA';
  reservaId: number | null;
  persona: { nombres: string; primerApellido: string };
  planificacion: { fecha: string; medico: { nombre: string; apellidoPaterno: string } };
}

export interface OcupacionConsultorio {
  reservaId?: number;
  consultorioId: number;
  profesional: string;
  paciente?: string;
}

type NotaGuardada = NotaConsulta & { id: number; fecha: string };

@Injectable({ providedIn: 'root' })
export class FichajeService {
  private readonly base = `${environment.apiUrl}/fichaje`;

  constructor(private http: HttpClient, private auth: AuthService) {}

  accesos(): Observable<ItemMenu[]> {
    return this.get<ItemMenu[]>('accesos');
  }

  puedeRecibir(): Observable<boolean> {
    return this.accesos().pipe(map(menus => menus.some(m => m.mns_ruta === '/fichaje/turnos')));
  }

  registrarLlegada(id: number): Observable<unknown> {
    return this.http.post(`${this.base}/turnos/${id}/llegada`, {});
  }

  cola(seccion: 'signos-vitales' | 'consultorios'): Observable<TurnoFichaje[]> {
    return this.get<TurnoFichaje[]>(`${seccion}/cola`);
  }

  tablero(): Observable<{ sede: string; llamados: LlamadoFichaje[] }> {
    return this.get<{ sede: string; llamados: LlamadoFichaje[] }>('llamados');
  }

  ocupacion(): Observable<OcupacionConsultorio[]> {
    return this.get<OcupacionConsultorio[]>('gestion-consultorios/ocupacion');
  }

  liberarConsultorio(consultorioId: number): Observable<{ consultorioId: number; liberados: number }> {
    return this.http
      .post<{ data: { consultorioId: number; liberados: number } }>(`${this.base}/gestion-consultorios/${consultorioId}/liberar`, {})
      .pipe(map(({ data }) => data));
  }

  llamar(seccion: string, id: number): Observable<unknown> {
    return this.http.post(`${this.base}/${seccion}/${id}/llamar`, {});
  }

  llamarEnTv(reservaId: number, destino: string): Observable<{ id: number; reservaId: number; destino: string; creadoEn: string }> {
    return this.http
      .post<{ data: { id: number; reservaId: number; destino: string; creadoEn: string } }>(
        `${this.base}/llamados/consulta-externa/${reservaId}`,
        { destino }
      )
      .pipe(map(({ data }) => data));
  }

  iniciar(id: number): Observable<unknown> {
    return this.http.post(`${this.base}/consultorios/${id}/iniciar`, {});
  }

  guardarSignos(id: number, datos: object): Observable<NotaGuardada> {
    return this.postNota(`signos-vitales/${id}/registro`, datos);
  }

  finalizar(id: number, datos: object): Observable<NotaGuardada> {
    return this.postNota(`consultorios/${id}/finalizar`, datos);
  }

  borrador(id: number): Observable<Partial<NotaConsulta> | null> {
    return this.get<Partial<NotaConsulta> | null>(`consultorios/${id}/borrador`);
  }

  guardarBorrador(id: number, datos: object): Observable<unknown> {
    return this.http.put(`${this.base}/consultorios/${id}/borrador`, datos);
  }

  solicitarExtra(datos: { personaId: number; planificacionId: number; hora: string; motivo: string; referenciaInterconsultaId?: number }): Observable<unknown> {
    return this.http.post(`${this.base}/turnos/extra`, datos);
  }

  solicitudesExtra(coordinacion: boolean): Observable<SolicitudExtra[]> {
    return this.get<SolicitudExtra[]>(`${coordinacion ? 'horarios' : 'turnos'}/extra`);
  }

  resolverExtra(id: number, autorizar: boolean): Observable<unknown> {
    return this.http.patch(`${this.base}/horarios/extra/${id}`, { autorizar });
  }

  configurarExtra(id: number, limite: number): Observable<unknown> {
    return this.http.put(`${this.base}/horarios/planificacion/${id}/cupos-extra`, { limite });
  }

  cambios(seccion: string): Observable<unknown> {
    const datos = this.auth.obtenerSesion();
    if (!datos) return EMPTY;
    if (datos.alcanceDatos === 'global_local' && !this.auth.obtenerEstablecimientoOperacion()) return timer(0);
    const enVivo = new Observable<void>(subscriber => {
      const socket = io({
        path: `${this.base}/tiempo-real`,
        auth: {
          token: datos.token, seccion,
          sedeId: datos.alcanceDatos === 'global_local' ? this.auth.obtenerEstablecimientoOperacion()?.stb_id : undefined
        }
      });
      const actualizar = () => subscriber.next();
      socket.on('connect', actualizar).on('fichaje:actualizar', actualizar);
      socket.on('disconnect', motivo => {
        if (motivo === 'io server disconnect' && datos.token === this.auth.obtenerSesion()?.token) socket.connect();
      });
      return () => {
        socket.removeAllListeners();
        socket.disconnect();
      };
    });
    return merge(timer(0, 15000), enVivo);
  }

  private get<T>(ruta: string): Observable<T> {
    return this.http.get<{ data: T }>(`${this.base}/${ruta}`).pipe(map(({ data }) => data));
  }

  private postNota(ruta: string, datos: object): Observable<NotaGuardada> {
    return this.http.post<{ data: NotaGuardada }>(`${this.base}/${ruta}`, datos).pipe(map(({ data }) => data));
  }
}
