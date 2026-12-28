import { Component } from '@angular/core';
import { PaginaAlp } from '../pagina-alp';

interface Reporte { tipo: string; titulo: string; columnas: { titulo: string; tipo: 'texto' | 'cantidad' | 'dinero' }[]; filas: (string | number)[][]; total: (string | number)[] | null; }

/** Reportes y los filtros que usa cada uno. */
const TIPOS = [
  { id: 'inventario', nombre: 'Inventario de la gestión', filtros: ['partida'] },
  { id: 'resumen-gestion', nombre: 'Resumen por Familia/Partida', filtros: [] },
  { id: 'kardex', nombre: 'Kardex físico valorado', filtros: ['fechas', 'partida', 'codigo'] },
  { id: 'resumen-departamento', nombre: 'Entregas por destino y producto', filtros: ['fechas', 'destino'] },
  { id: 'entradas', nombre: 'Entradas', filtros: ['fechas', 'partida', 'destino'] },
  { id: 'salidas', nombre: 'Salidas', filtros: ['fechas', 'partida', 'destino'] },
  { id: 'sin-movimiento', nombre: 'Productos sin movimiento', filtros: [] },
  { id: 'existencias-bajas', nombre: 'Productos en mínimo o por debajo', filtros: [] },
  { id: 'valoracion', nombre: 'Valoración económica', filtros: ['partida'] },
];

@Component({ standalone: false, selector: 'app-alp-reportes', templateUrl: './reportes.page.html' })
export class ReportesPage extends PaginaAlp {
  readonly tipos = TIPOS;
  readonly maximo = 300;
  reporte: Reporte | null = null;
  partidas: string[] = [];
  tipo = 'inventario';
  desde = '';
  hasta = '';
  partida = '';
  codigo = '';
  destino = '';
  descargando = false;

  protected async traer() {
    const [reporte, { partidas }] = await Promise.all([this.api.get<Reporte>('reportes', this.filtros()), this.api.get<{ partidas: string[] }>('productos')]);
    return () => { this.reporte = reporte; this.partidas = partidas; };
  }

  usa(filtro: string): boolean { return Boolean(this.tipos.find(t => t.id === this.tipo)?.filtros.includes(filtro)); }
  esNumero(valor: string | number): valor is number { return typeof valor === 'number'; }

  async exportar(formato: 'excel' | 'pdf'): Promise<void> {
    this.descargando = true;
    await this.api.descargar(`reportes/${formato}`, `${this.tipo}_${this.ctx.hoy}.${formato === 'pdf' ? 'pdf' : 'xlsx'}`, this.filtros());
    this.descargando = false;
  }

  private filtros() {
    return {
      tipo: this.tipo, desde: this.usa('fechas') ? this.desde : '', hasta: this.usa('fechas') ? this.hasta : '', partida: this.usa('partida') ? this.partida : '',
      codigo: this.usa('codigo') ? this.codigo.trim() : '', destino: this.usa('destino') ? this.destino.trim() : '',
    };
  }
}
