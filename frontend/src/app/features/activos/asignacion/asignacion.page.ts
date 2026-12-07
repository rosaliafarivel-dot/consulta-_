import { Component, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogo, ActivoCustodio, ActivoFijo, ResultadoAsignacionMultiple, TipoAsignacion } from '../../../core/models/activo.model';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { actasDeDevolucion, mensajeError, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-asignacion-multiple',
  templateUrl: './asignacion.page.html',
  styleUrls: ['./asignacion.page.scss']
})
export class AsignacionMultiplePage implements OnDestroy {
  catalogo: ActivoCatalogo | null = null;
  custodiosOpc: OpcionBuscable[] = [];
  q = '';
  resultados: ActivoFijo[] = [];
  totalResultados = 0;
  seleccionados = new Map<number, ActivoFijo>();
  custodioId: number | null = null;
  tipo: TipoAsignacion = 'ASIGNACION';
  observaciones = '';
  buscando = false;
  pagina = 1;
  readonly porPagina = 25;
  errorCatalogo = '';
  errorBusqueda = '';
  /** Atajo para el caso típico tras la migración: activos con estado de asignación pero sin custodio vigente. */
  soloSinCustodio = false;
  guardando = false;
  resultado: ResultadoAsignacionMultiple | null = null;
  /** Vuelve a abrir las actas (devolución + asignación) de la última operación. */
  abrirActas: (() => void) | null = null;
  readonly textoEstado = textoEstado;
  private temporizador?: ReturnType<typeof setTimeout>;
  private consulta?: Subscription;

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService, private ruta: ActivatedRoute) {}

  ionViewWillEnter(): void {
    const lote = this.activos.asignablesSeleccionados;
    const sinCustodio = this.ruta.snapshot.queryParamMap.get('sinCustodio') === '1';
    if (lote.length || sinCustodio) {
      this.seleccionados = new Map(lote.map(a => [a.id, a]));
      this.activos.asignablesSeleccionados = [];
      this.q = '';
      this.soloSinCustodio = sinCustodio;
      this.custodioId = null;
      this.observaciones = '';
      this.tipo = 'ASIGNACION';
    }
    this.buscar();
    this.cargarCatalogo();
  }

  cargarCatalogo(): void {
    this.catalogo = null;
    this.errorCatalogo = '';
    this.activos.obtenerCatalogo().subscribe({
      next: c => {
        this.catalogo = c;
        this.custodiosOpc = c.custodios.map(x => ({
          valor: x.id, etiqueta: x.nombreCompleto, detalle: [x.ci, x.cargo, x.area].filter(Boolean).join(' · ') || null
        }));
        if (!this.custodioElegido) this.custodioId = null;
      },
      error: e => this.errorCatalogo = mensajeError(e, 'No se pudieron cargar los custodios.')
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    this.consulta?.unsubscribe();
  }

  get custodioElegido(): ActivoCustodio | null {
    return this.custodioId ? this.catalogo?.custodios.find(c => c.id === this.custodioId) ?? null : null;
  }

  get lista(): ActivoFijo[] { return [...this.seleccionados.values()]; }

  alEscribir(texto: string): void {
    this.q = texto;
    clearTimeout(this.temporizador);
    this.consulta?.unsubscribe();
    this.buscando = true;
    this.temporizador = setTimeout(() => this.buscar(), 350);
  }

  buscar(pagina = 1): void {
    clearTimeout(this.temporizador);
    this.consulta?.unsubscribe();
    this.pagina = pagina;
    this.buscando = true;
    this.errorBusqueda = '';
    this.consulta = this.activos.listar({
      q: this.q, sinCustodio: this.soloSinCustodio, asignables: true, pagina, porPagina: this.porPagina
    }).subscribe({
      next: r => {
        this.resultados = r.items;
        this.totalResultados = r.total;
        this.buscando = false;
      },
      error: e => {
        this.resultados = [];
        this.buscando = false;
        this.errorBusqueda = mensajeError(e, 'No se pudieron cargar los activos.');
      }
    });
  }

  alternarSinCustodio(): void {
    this.soloSinCustodio = !this.soloSinCustodio;
    this.buscar();
  }

  alternar(a: ActivoFijo): void {
    if (this.seleccionados.has(a.id)) this.seleccionados.delete(a.id); else this.seleccionados.set(a.id, a);
  }

  seleccionarTodos(): void { this.resultados.forEach(a => this.seleccionados.set(a.id, a)); }
  vaciarSeleccion(): void { this.seleccionados.clear(); }

  private esActivosFijos(area?: string | null): boolean { return (area ?? '').trim().toUpperCase() === 'ACTIVOS FIJOS'; }

  /** Encargado de Activos Fijos que recibirá las devoluciones. */
  get encargado(): ActivoCustodio | null {
    return this.catalogo?.custodios.find(c => c.id === this.catalogo?.encargadoDevolucionId) ?? null;
  }

  /** Cuántos de los elegidos tienen hoy un custodio de otra área y pasarán primero por Activos Fijos. */
  get aDevolver(): number {
    if (this.esActivosFijos(this.custodioElegido?.area)) return 0;
    return this.lista.filter(a => a.custodio && !this.esActivosFijos(a.custodio.area)).length;
  }

  confirmar(): void {
    if (this.guardando || this.seleccionados.size > 500) return;
    const destino = this.custodioElegido;
    if (!this.custodioId || !destino) { this.toast.advertencia('Elija el custodio destino'); return; }
    if (this.seleccionados.size === 0) { this.toast.advertencia('Seleccione al menos un activo'); return; }
    this.guardando = true;
    this.resultado = null;
    this.abrirActas = null;
    const enviados = this.lista;
    const { tipo, observaciones } = this;
    this.activos.asignarMultiple({ activoIds: enviados.map(a => a.id), custodioId: this.custodioId, tipo, observaciones }).subscribe({
      next: r => {
        this.guardando = false;
        this.resultado = r;
        const omitidos = new Set(r.omitidos.map(o => o.id));
        const asignados = enviados.filter(a => !omitidos.has(a.id));
        enviados.forEach(a => this.seleccionados.delete(a.id));
        this.buscar();
        if (r.advertencia) this.toast.advertencia(r.advertencia);
        if (r.omitidos.length) this.toast.advertencia('Revise los activos omitidos en el resultado.');
        else this.toast.exito('Asignación registrada.');
        if (asignados.length) {
          // Las actas salen al asignar: una de devolución por cada custodio que entregó + la de asignación.
          const devoluciones = actasDeDevolucion(r.devoluciones, new Map(asignados.map(a => [a.id, a])), { observaciones });
          const abrir = () => this.pdf.actasDeMovimiento(devoluciones, { custodio: destino, activos: asignados, opciones: { tipo, observaciones } }, 'actas_asignacion.pdf');
          this.abrirActas = abrir;
          abrir();
        }
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }
}
