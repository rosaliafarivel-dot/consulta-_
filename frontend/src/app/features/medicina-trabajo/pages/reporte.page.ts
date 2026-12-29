import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { imprimirReporte } from '../documentos';
import { opcionesEmpresa } from '../lista-mdt';
import { Celda, Parametros, Reporte, SeccionReporte } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { DefinicionReporte, FiltroReporte } from '../reportes';

/** Una sola pantalla para todos los reportes: qué filtros usa cada uno está en reportes.ts. */
@Component({ standalone: false, selector: 'app-mdt-reporte', templateUrl: './reporte.page.html' })
export class ReportePage extends PaginaMdt {
  readonly r = inject(ActivatedRoute).snapshot.data['reporte'] as DefinicionReporte;
  f: Parametros = this.iniciales();
  /** Los filtros del reporte que está en pantalla: con ellos se descarga el Excel. */
  private usados: Parametros = {};
  datos: Reporte | null = null;
  medicos: { id: number; nombre: string }[] = [];
  empresas: OpcionBuscable[] = [];

  private iniciales(): Parametros {
    const hoy = this.ctx.hoy;
    const desde = this.r.inicio === 'mes' ? `${hoy.slice(0, 8)}01` : hoy;
    return { medico: null, empresa: null, q: '', tipo: '', ...(this.r.inicio === 'todo' ? { desde: '', hasta: '' } : { desde, hasta: hoy }) };
  }

  usa(filtro: FiltroReporte): boolean { return this.r.filtros.includes(filtro); }

  override ngOnInit(): void {
    if (this.usa('medico')) this.api.get<{ medicos: ReportePage['medicos'] }>('reportes/opciones').then(o => { this.medicos = o.medicos; }).catch(err => this.api.avisarError(err));
    if (this.usa('empresa')) opcionesEmpresa(this.api).then(e => { this.empresas = e; }).catch(err => this.api.avisarError(err));
    if (this.usa('medico') || this.usa('empresa')) this.cargando = false;
    else super.ngOnInit();
  }

  protected async traer() {
    const filtros: Parametros = {};
    for (const k of this.r.filtros) for (const clave of k === 'periodo' ? ['desde', 'hasta'] : [k]) filtros[clave] = this.f[clave];
    const datos = await this.api.get<Reporte>(`reportes/${this.r.clave}`, filtros);
    return () => { this.datos = datos; this.usados = filtros; };
  }

  generar(): void { this.cargar(); }
  numero(v: Celda): boolean { return typeof v === 'number'; }
  largo(s: SeccionReporte, v: Celda): number { return Math.round(120 * Number(v) / Math.max(1, ...s.filas.map(fila => Number(fila[s.barras ?? 0])))); }
  imprimir(): void { if (this.datos) imprimirReporte(this.datos); }
  excel(): void { this.api.descargar(`reportes/${this.r.clave}/excel`, `${this.r.clave}.xlsx`, this.usados); }
}
