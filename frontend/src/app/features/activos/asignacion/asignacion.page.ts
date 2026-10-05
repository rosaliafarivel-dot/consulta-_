import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogo, ActivoCustodio, ActivoFijo, ResultadoAsignacionMultiple, TipoAsignacion } from '../../../core/models/activo.model';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { mensajeError, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-asignacion-multiple',
  templateUrl: './asignacion.page.html',
  styleUrls: ['./asignacion.page.scss']
})
export class AsignacionMultiplePage implements OnInit, OnDestroy {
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
  yaBusco = false;
  /** Atajo para el caso típico tras la migración: activos con estado de asignación pero sin custodio vigente. */
  soloSinCustodio = false;
  guardando = false;
  resultado: ResultadoAsignacionMultiple | null = null;
  ultimoCustodio: ActivoCustodio | null = null;
  ultimosAsignados: ActivoFijo[] = [];
  ultimoTipo: TipoAsignacion = 'ASIGNACION';
  ultimaObservacion = '';
  readonly textoEstado = textoEstado;
  private temporizador?: ReturnType<typeof setTimeout>;

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService, private ruta: ActivatedRoute) {}

  ngOnInit(): void {
    // Llegan desde el aviso de Resumen con ?sinCustodio=1: se listan de una vez.
    if (this.ruta.snapshot.queryParamMap.get('sinCustodio') === '1') { this.soloSinCustodio = true; this.buscar(); }
    this.activos.obtenerCatalogo().subscribe({
      next: c => {
        this.catalogo = c;
        this.custodiosOpc = c.custodios.map(x => ({
          valor: x.id, etiqueta: x.nombreCompleto, detalle: [x.cargo, x.area].filter(Boolean).join(' · ') || null
        }));
      },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  ngOnDestroy(): void { clearTimeout(this.temporizador); }

  get custodioElegido(): ActivoCustodio | null {
    return this.custodioId ? this.catalogo?.custodios.find(c => c.id === this.custodioId) ?? null : null;
  }

  get lista(): ActivoFijo[] { return [...this.seleccionados.values()]; }

  /** Busca al dejar de escribir (con 2+ letras), sin botón: menos pasos. */
  alEscribir(texto: string): void {
    this.q = texto;
    clearTimeout(this.temporizador);
    if (texto.trim().length < 2 && !(this.soloSinCustodio && !texto.trim())) return;
    this.temporizador = setTimeout(() => this.buscar(), 350);
  }

  buscar(): void {
    clearTimeout(this.temporizador);
    if (!this.q.trim() && !this.soloSinCustodio) return;
    this.buscando = true;
    this.yaBusco = true;
    this.activos.listar({ q: this.q, sinCustodio: this.soloSinCustodio, porPagina: 50 }).subscribe({
      next: r => {
        this.resultados = r.items.filter(a => a.estado !== 'BAJA' && a.estado !== 'EN_SALIDA');
        this.totalResultados = r.total;
        this.buscando = false;
      },
      error: e => { this.buscando = false; this.toast.error(mensajeError(e)); }
    });
  }

  alternarSinCustodio(): void {
    this.soloSinCustodio = !this.soloSinCustodio;
    if (this.soloSinCustodio || this.q.trim()) this.buscar(); else { this.resultados = []; this.totalResultados = 0; this.yaBusco = false; }
  }

  alternar(a: ActivoFijo): void {
    if (this.seleccionados.has(a.id)) this.seleccionados.delete(a.id); else this.seleccionados.set(a.id, a);
  }

  seleccionarTodos(): void { this.resultados.forEach(a => this.seleccionados.set(a.id, a)); }
  vaciarSeleccion(): void { this.seleccionados.clear(); }

  confirmar(): void {
    if (!this.custodioId) { this.toast.advertencia('Elija el custodio destino'); return; }
    if (this.seleccionados.size === 0) { this.toast.advertencia('Seleccione al menos un activo'); return; }
    this.guardando = true;
    const enviados = this.lista;
    this.activos.asignarMultiple({
      activoIds: enviados.map(a => a.id), custodioId: this.custodioId, tipo: this.tipo, observaciones: this.observaciones
    }).subscribe({
      next: r => {
        this.guardando = false;
        this.resultado = r;
        const omitidos = new Set(r.omitidos.map(o => o.id));
        this.ultimosAsignados = enviados.filter(a => !omitidos.has(a.id));
        this.ultimoCustodio = this.custodioElegido;
        this.ultimoTipo = this.tipo;
        this.ultimaObservacion = this.observaciones;
        this.seleccionados.clear();
        this.resultados = [];
        this.toast.exito(`${r.asignados} activo(s) asignados`);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  generarActa(): void {
    if (this.ultimoCustodio && this.ultimosAsignados.length) {
      this.pdf.actaAsignacion(this.ultimoCustodio, this.ultimosAsignados, { tipo: this.ultimoTipo, observaciones: this.ultimaObservacion });
    }
  }
}
