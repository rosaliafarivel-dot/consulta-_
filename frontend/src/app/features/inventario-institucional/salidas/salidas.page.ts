import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { IinCatalogos, IinLoteDisponible, IinProducto, IinSalidaResumen } from '../../../core/models/inventario-institucional.model';

interface Linea { producto: IinProducto; lotes: IinLoteDisponible[]; loteId: number | null; cantidad: number | null; }

/** Historial de notas de salida y registro de una nueva: el lote se elige por vencimiento (FEFO) y el stock se descuenta al guardar. */
@Component({
  standalone: false,
  selector: 'app-salidas-iin',
  templateUrl: './salidas.page.html',
  styleUrls: ['./salidas.page.scss']
})
export class SalidasIinPage implements OnInit, OnDestroy {
  readonly porPagina = 50;
  catalogos: IinCatalogos | null = null;
  puedeEscribir = false;

  cargando = true;
  filas: IinSalidaResumen[] = [];
  total = 0;
  pagina = 1;
  buscar = '';
  desde = '';
  hasta = '';
  descargando: number | null = null;

  abierto = false;
  guardando = false;
  numeroSalida: number | null = null;
  unidades: OpcionBuscable[] = [];
  unidadId: number | null = null;
  f = this.formularioVacio();
  lineas: Linea[] = [];

  consulta = '';
  resultados: IinProducto[] = [];
  buscando = false;
  mostrarResultados = false;

  private busqueda$ = new Subject<string>();
  private producto$ = new Subject<string>();
  private sub = new Subscription();

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService) {}

  ngOnInit(): void {
    this.puedeEscribir = this.api.puedeEscribir;
    this.api.catalogos().subscribe({
      next: c => { this.catalogos = c; this.f.almacen_id = c.almacen_defecto_id ?? 0; this.unidades = c.unidades.map(u => ({ valor: u.id, etiqueta: u.nombre, detalle: u.tipo })); }
    });
    this.sub.add(this.busqueda$.pipe(debounceTime(350), distinctUntilChanged()).subscribe(() => { this.pagina = 1; this.cargar(); }));
    this.sub.add(this.producto$.pipe(debounceTime(300), distinctUntilChanged(), switchMap(q => {
      if (q.length < 2) { this.resultados = []; this.buscando = false; return of(null); }
      this.buscando = true;
      return this.api.buscarProductos(q);
    })).subscribe({ next: r => { if (r) { this.resultados = r; } this.buscando = false; }, error: () => { this.buscando = false; } }));
    this.cargar();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }

  private formularioVacio() {
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
    return { fecha_salida: hoy, almacen_id: 0, numero_pedido: '', solicitado_por: '', entregado_a: '', observaciones: '' };
  }

  alEscribir(v: string): void { this.buscar = v; this.busqueda$.next(v.trim()); }
  cargar(): void {
    this.cargando = true;
    this.api.salidas({ buscar: this.buscar.trim(), desde: this.desde, hasta: this.hasta, pagina: this.pagina, por_pagina: this.porPagina }).subscribe({
      next: r => { this.filas = r.items; this.total = r.total; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar el historial'); }
    });
  }
  filtrarFechas(): void { this.pagina = 1; this.cargar(); }
  cambiarPagina(p: number): void { this.pagina = p; this.cargar(); }

  descargar(f: IinSalidaResumen): void {
    this.descargando = f.id;
    this.api.salida(f.id).subscribe({
      next: async d => { try { await this.pdf.notaSalida(d); } finally { this.descargando = null; } },
      error: () => { this.descargando = null; this.toast.error('No se pudo generar la nota'); }
    });
  }

  abrir(): void {
    this.f = this.formularioVacio(); this.f.almacen_id = this.catalogos?.almacen_defecto_id ?? 0;
    this.lineas = []; this.unidadId = null; this.consulta = ''; this.resultados = []; this.abierto = true;
    this.api.siguienteNumeroSalida().subscribe({ next: r => this.numeroSalida = r.numero_salida });
  }

  alBuscarProducto(v: string): void { this.consulta = v; this.mostrarResultados = true; this.producto$.next(v.trim()); }

  agregar(p: IinProducto): void {
    this.consulta = ''; this.resultados = []; this.mostrarResultados = false;
    this.api.lotesDeProducto(p.id, this.f.almacen_id).subscribe({
      next: lotes => {
        if (!lotes.length) { this.toast.advertencia(`${p.nombre} no tiene lotes con stock`); return; }
        this.lineas.push({ producto: p, lotes, loteId: lotes[0].id, cantidad: null });
      },
      error: () => this.toast.error('No se pudieron cargar los lotes')
    });
  }
  quitar(i: number): void { this.lineas.splice(i, 1); }

  lote(l: Linea): IinLoteDisponible | undefined { return l.lotes.find(x => x.id === l.loteId); }
  etiquetaLote(x: IinLoteDisponible): string {
    return `${x.codigo_lote} Â· vence ${x.fecha_vencimiento ? x.fecha_vencimiento.split('-').reverse().join('/') : 'N/A'} Â· disp. ${x.cantidad_actual}`;
  }
  vencido(l: Linea): boolean { const x = this.lote(l); return !!x?.fecha_vencimiento && x.fecha_vencimiento < this.f.fecha_salida; }
  importe(l: Linea): number { return Math.round((Number(l.cantidad) || 0) * (this.lote(l)?.precio_unitario ?? 0) * 100) / 100; }
  get totalImporte(): number { return this.lineas.reduce((s, l) => s + this.importe(l), 0); }

  /** Cantidad pedida del mismo lote en todas las lÃ­neas (el servidor tambiÃ©n suma lotes repetidos). */
  private pedidoDelLote(id: number | null): number { return this.lineas.filter(l => l.loteId === id).reduce((s, l) => s + (Number(l.cantidad) || 0), 0); }

  guardar(): void {
    if (!this.unidadId) { this.toast.advertencia('Selecciona la unidad solicitante (destino)'); return; }
    if (!this.f.solicitado_por.trim()) { this.toast.advertencia('Indica quiÃ©n solicita'); return; }
    if (!this.lineas.length) { this.toast.advertencia('Agrega al menos un producto'); return; }
    for (const [i, l] of this.lineas.entries()) {
      const n = Number(l.cantidad); const x = this.lote(l);
      if (!Number.isInteger(n) || n < 1) { this.toast.advertencia(`Ãtem ${i + 1}: la cantidad debe ser un entero mayor que 0`); return; }
      if (!x || this.pedidoDelLote(l.loteId) > x.cantidad_actual) { this.toast.advertencia(`Ãtem ${i + 1}: stock insuficiente en el lote (disponible ${x?.cantidad_actual ?? 0})`); return; }
    }
    this.guardando = true;
    this.api.crearSalida({
      ...this.f, unidad_id: this.unidadId,
      detalle: this.lineas.map(l => ({ lote_id: l.loteId as number, cantidad: Number(l.cantidad) }))
    }).subscribe({
      next: r => {
        this.guardando = false; this.abierto = false; this.toast.exito(`Salida N.Âº ${r.numero_salida} registrada`);
        this.pagina = 1; this.cargar();
        this.api.salida(r.salida_id).subscribe({ next: d => this.pdf.notaSalida(d) });
      },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar la salida'); }
    });
  }
}

