import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { CODIGO_ESPECIALIDAD } from '../constants/especialidades.constants';
import { ContextoAtencion, DatosFicha } from '../models/ficha-especialidad.model';
import { OdontologiaService } from './odontologia.service';

/** Tipo de ficha en la URL del backend, por código de especialidad. */
const TIPO_POR_CODIGO: Record<string, string> = {
  [CODIGO_ESPECIALIDAD.GINECOLOGIA]: 'ginecologica',
  [CODIGO_ESPECIALIDAD.OBSTETRICIA]: 'obstetrica',
  [CODIGO_ESPECIALIDAD.PEDIATRIA]: 'pediatrica',
  [CODIGO_ESPECIALIDAD.OFTALMOLOGIA]: 'oftalmologica',
};

/**
 * Despacha la ficha clínica que corresponde a la especialidad de la atención.
 *
 * Existe para que `consulta.page` no acumule una rama por especialidad: la
 * página pregunta por el código y llama a dos métodos genéricos. Agregar una
 * especialidad nueva es agregar una entrada al registro, no tocar la pantalla.
 */

interface ManejadorFicha {
  /** Datos iniciales del formulario; suele venir de la ficha anterior del paciente. */
  cargarPrevia(personaId: number, ci: string): Observable<DatosFicha>;
  guardar(ctx: ContextoAtencion, datos: DatosFicha): Observable<unknown>;
  /** Estado vacío, para saber si el médico tocó algo. */
  vacia(): DatosFicha;
}

@Injectable({ providedIn: 'root' })
export class FichaEspecialidadService {

  private readonly base = environment.apiUrl;
  private readonly registro: Record<string, ManejadorFicha>;

  constructor(private http: HttpClient, private odontologia: OdontologiaService) {
    this.registro = {
      [CODIGO_ESPECIALIDAD.ODONTOLOGIA]: this.manejadorOdontologia(),
      [CODIGO_ESPECIALIDAD.GINECOLOGIA]: this.manejadorGenerico('ginecologica'),
      [CODIGO_ESPECIALIDAD.OBSTETRICIA]: this.manejadorGenerico('obstetrica'),
      [CODIGO_ESPECIALIDAD.PEDIATRIA]: this.manejadorGenerico('pediatrica'),
      [CODIGO_ESPECIALIDAD.OFTALMOLOGIA]: this.manejadorGenerico('oftalmologica'),
    };
  }

  tieneFicha(codigo: string | null | undefined): boolean {
    return !!codigo && codigo in this.registro;
  }

  vacia(codigo: string): DatosFicha {
    return this.registro[codigo]?.vacia() ?? {};
  }

  cargarPrevia(codigo: string, personaId: number, ci: string): Observable<DatosFicha> {
    const manejador = this.registro[codigo];
    if (!manejador) return of({});
    // Sin antecedentes se arranca en blanco; no es un error que deba frenar la atención.
    return manejador.cargarPrevia(personaId, ci).pipe(catchError(() => of(manejador.vacia())));
  }

  /** Historial de fichas del paciente, de la más reciente a la más antigua. */
  historial(codigo: string, personaId: number): Observable<DatosFicha[]> {
    const tipo = TIPO_POR_CODIGO[codigo];
    if (!tipo) return of([]);
    return this.http
      .get<{ data: DatosFicha[] }>(`${this.base}/fichas/${tipo}`, { params: { personaId } })
      .pipe(map(({ data }) => data), catchError(() => of([])));
  }

  guardar(codigo: string, ctx: ContextoAtencion, datos: DatosFicha): Observable<unknown> {
    const manejador = this.registro[codigo];
    if (!manejador) return of(null);
    return manejador.guardar(ctx, datos);
  }

  // ── Manejadores ───────────────────────────────────────────────────

  /**
   * Odontología quedó con su propio módulo de backend por razones históricas;
   * el registro la envuelve para que la página la trate como a cualquier otra.
   */
  private manejadorOdontologia(): ManejadorFicha {
    return {
      vacia: () => ({ odontograma: [] }),
      cargarPrevia: (personaId, ci) => this.odontologia.listarConsultas(ci, personaId).pipe(
        map(consultas => {
          const ultima = [...consultas].sort((a, b) => b.cod_fecha.localeCompare(a.cod_fecha))[0];
          return { odontograma: ultima?.cod_odontograma ?? [] };
        })
      ),
      guardar: (ctx, datos) => this.odontologia.crearConsulta({
        personaId: ctx.personaId,
        ci: ctx.ci,
        paciente: ctx.nombreCompleto,
        motivo: ctx.motivo,
        diagnostico: ctx.diagnostico,
        odontograma: (datos as { odontograma: [] }).odontograma,
        reservaId: ctx.reservaId,
        notaConsultaId: ctx.notaConsultaId,
      }),
    };
  }

  /** Las cuatro fichas nuevas comparten endpoint: `/api/fichas/<tipo>`. */
  private manejadorGenerico(tipo: string): ManejadorFicha {
    return {
      vacia: () => ({}),
      cargarPrevia: personaId => this.http
        .get<{ data: DatosFicha[] }>(`${this.base}/fichas/${tipo}`, { params: { personaId } })
        .pipe(map(({ data }) => data[0] ?? {})),
      guardar: (ctx, datos) => this.http.post(`${this.base}/fichas/${tipo}`, {
        personaId: ctx.personaId,
        ci: ctx.ci,
        paciente: ctx.nombreCompleto,
        reservaId: ctx.reservaId,
        notaConsultaId: ctx.notaConsultaId,
        ...datos,
      }),
    };
  }
}
