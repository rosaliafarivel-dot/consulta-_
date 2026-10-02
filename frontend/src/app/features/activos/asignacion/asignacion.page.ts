import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogo, ActivoCustodio, ActivoFijo, ResultadoAsignacionMultiple, TipoAsignacion } from '../../../core/models/activo.model';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { mensajeError, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-asignacion-multiple',
  templateUrl: './asignacion.page.html',
  styleUrls: ['./asignacion.page.scss']
})
export class AsignacionMultiplePage implements OnInit {
  catalogo: ActivoCatalogo | null = null;
  q = '';
  resultados: ActivoFijo[] = [];
  seleccionados = new Map<number, ActivoFijo>();
  custodioId: number | null = null;
  tipo: TipoAsignacion = 'ASIGNACION';
  observaciones = '';
  buscando = false;
  yaBusco = false;
  busquedaCustodio = '';
  guardando = false;
  resultado: ResultadoAsignacionMultiple | null = null;
  ultimoCustodio: ActivoCustodio | null = null;
  ultimosAsignados: ActivoFijo[] = [];
  ultimoTipo: TipoAsignacion = 'ASIGNACION';
  ultimaObservacion = '';
  readonly textoEstado = textoEstado;

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService) {}

  ngOnInit(): void {
    this.activos.obtenerCatalogo().subscribe({
      next: c => (this.catalogo = c),
      error: e => this.toast.error(mensajeError(e))
    });
  }

  buscar(): void {
    if (!this.q.trim()) return;
    this.buscando = true;
    this.yaBusco = true;
    this.activos.listar({ q: this.q, porPagina: 50 }).subscribe({
      next: r => { this.resultados = r.items.filter(a => a.estado !== 'BAJA' && a.estado !== 'EN_SALIDA'); this.buscando = false; },
      error: e => { this.buscando = false; this.toast.error(mensajeError(e)); }
    });
  }

  alternar(a: ActivoFijo): void {
    if (this.seleccionados.has(a.id)) this.seleccionados.delete(a.id); else this.seleccionados.set(a.id, a);
  }

  get lista(): ActivoFijo[] { return [...this.seleccionados.values()]; }

  seleccionarTodos(): void { this.resultados.forEach(a => this.seleccionados.set(a.id, a)); }

  // ── Custodio destino con búsqueda (hay cientos: un desplegable plano no sirve) ──
  get custodioElegido(): ActivoCustodio | null {
    return this.custodioId ? this.catalogo?.custodios.find(c => c.id === this.custodioId) ?? null : null;
  }

  get custodiosFiltrados(): ActivoCustodio[] {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(this.busquedaCustodio.trim());
    const todos = this.catalogo?.custodios ?? [];
    const coinciden = q ? todos.filter(c => norm(`${c.nombreCompleto} ${c.ci ?? ''} ${c.area ?? ''} ${c.cargo ?? ''}`).includes(q)) : todos;
    return coinciden.slice(0, 40);
  }

  elegirCustodio(c: ActivoCustodio): void { this.custodioId = c.id; this.busquedaCustodio = ''; }
  cambiarCustodio(): void { this.custodioId = null; }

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
        this.ultimoCustodio = this.catalogo?.custodios.find(c => c.id === this.custodioId) ?? null;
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
