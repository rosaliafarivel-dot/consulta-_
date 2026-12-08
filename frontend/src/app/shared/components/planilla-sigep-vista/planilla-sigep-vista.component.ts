import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';

@Component({
  standalone: false,
  selector: 'app-planilla-sigep-vista',
  templateUrl: './planilla-sigep-vista.component.html',
  styleUrls: ['./planilla-sigep-vista.component.scss'],
})
export class PlanillaSigepVistaComponent implements OnChanges {
  @Input() institucion = '';
  @Input() razonSocial = '';
  @Input() numeroPatronal = '';
  @Input() nit = '';
  @Input() codigoCut = '';
  @Input() periodo = '';
  @Input() metadatos: Record<string, any> | null = null;
  @Input() trabajadores: Array<any> = [];
  @Input() totalesAporte: {
    totalGanado?: number | string | null;
    aporteBase?: number | string | null;
    diferenciaSmn?: number | string | null;
    aporteDiferencia?: number | string | null;
    aporteTotal?: number | string | null;
  } | null = null;
  @Input() descargandoOriginal = false;
  @Input() descargandoConvalidada = false;
  @Input() mostrarAccionesDescarga = false;

  @Output() descargarOriginal = new EventEmitter<void>();
  @Output() descargarConvalidada = new EventEmitter<void>();

  pagina = 1;
  readonly tamanoPagina = 25;
  verTodas = false;

  ngOnChanges(): void {
    this.pagina = 1;
  }

  get totalFilas(): number {
    return this.trabajadores?.length || 0;
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.totalFilas / this.tamanoPagina));
  }

  get filasVisibles(): Array<any> {
    const lista = this.trabajadores || [];
    if (this.verTodas || lista.length <= this.tamanoPagina) return lista;
    const inicio = (this.pagina - 1) * this.tamanoPagina;
    return lista.slice(inicio, inicio + this.tamanoPagina);
  }

  get mesTexto(): string {
    if (this.metadatos?.['mesTexto']) return String(this.metadatos['mesTexto']);
    const mes = Number(String(this.periodo || '').split('-')[1]);
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return meses[mes - 1] || this.periodo || '—';
  }

  get gestionTexto(): string {
    if (this.metadatos?.['gestion']) return String(this.metadatos['gestion']);
    return String(this.periodo || '').split('-')[0] || '—';
  }

  get estructuraResumen(): string {
    return this.metadatos?.['estructuraProgramatica']?.['resumen']
      || (Array.isArray(this.metadatos?.['estructurasProgramaticas']) ? this.metadatos!['estructurasProgramaticas'].join(' · ') : '')
      || 'Estructura programática según planilla SIGEP convalidada';
  }

  get totalesColumnas() {
    const metaTot = this.metadatos?.['totalesCalculados'];
    if (metaTot) return metaTot;
    const sum = (fn: (t: any) => number) => Number((this.trabajadores || []).reduce((acc, t) => acc + fn(t), 0).toFixed(2));
    const hb = sum(t => this.num(t.haberBasico));
    const bAnt = sum(t => this.num(t.bonoAntiguedad));
    const oIng = sum(t => this.num(t.otrosIngresos ?? t.otrosBonos));
    const totIng = sum(t => this.num(t.totalIngresos ?? t.totalGanado ?? (this.num(t.haberBasico) + this.num(t.bonoAntiguedad) + this.num(t.otrosIngresos ?? t.otrosBonos))));
    const rcIva = sum(t => this.num(t.rcIva));
    const afp = sum(t => this.num(t.afp));
    const oDesc = sum(t => this.num(t.otrosDescuentos));
    const totDesc = sum(t => this.num(t.totalDescuentos ?? (this.num(t.rcIva) + this.num(t.afp) + this.num(t.otrosDescuentos))));
    const liq = Number((totIng - totDesc).toFixed(2));
    return { haberBasico: hb, bonoAntiguedad: bAnt, otrosIngresos: oIng, totalIngresos: totIng, rcIva, afp, otrosDescuentos: oDesc, totalDescuentos: totDesc, liquidoPagable: liq };
  }

  num(v: unknown): number {
    const n = Number(String(v ?? 0).replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }

  monto(v: unknown): string {
    return this.num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  cambiarPagina(p: number): void {
    this.pagina = Math.max(1, Math.min(this.totalPaginas, p));
  }

  alternarVerTodas(): void {
    this.verTodas = !this.verTodas;
    this.pagina = 1;
  }

  imprimir(): void {
    if (typeof window !== 'undefined') window.print();
  }
}
