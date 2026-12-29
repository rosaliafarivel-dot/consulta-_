import { Directive, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { OpcionBuscable } from '../../shared/components/select-buscable/select-buscable.component';
import { Lista, MedicinaTrabajoService, Parametros } from './medicina-trabajo.service';
import { PaginaMdt } from './pagina-mdt';

export const opcionesEmpresa = async (api: MedicinaTrabajoService): Promise<OpcionBuscable[]> =>
  (await api.get<{ id: number; nombre: string; nit: string }[]>('empresas/opciones')).map(e => ({ valor: e.id, etiqueta: e.nombre, detalle: `NIT ${e.nit}` }));

/** Base de las listas con filtros y páginas. */
@Directive()
export abstract class ListaMdt<T> extends PaginaMdt {
  protected readonly ruta = inject(ActivatedRoute);
  lista: Lista<T> = { total: 0, pagina: 1, paginas: 1, filas: [] };
  filtros: Parametros = this.vacios();

  protected abstract endpoint(): string;
  protected abstract vacios(): Parametros;

  protected async traer() {
    const r = await this.api.get<Lista<T>>(this.endpoint(), { ...this.filtros, pagina: this.lista.pagina });
    return () => { this.lista = r; };
  }

  irA(pagina: number): void { this.lista.pagina = pagina; this.cargar(); }
  limpiar(): void { this.filtros = this.vacios(); this.irA(1); }
}
