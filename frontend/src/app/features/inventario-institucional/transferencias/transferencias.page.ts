import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { IinCatalogos, IinLoteDisponible, IinProducto, IinTransferenciaResumen } from '../../../core/models/inventario-institucional.model';

interface Linea { producto: IinProducto; lotes: IinLoteDisponible[]; loteId: number | null; cantidad: number | null; }

/** Transferencia entre almacenes: un solo movimiento «sale de A → entra a B» (la recepción es inmediata). */
@Component({
  standalone: false,
  selector: 'app-transferencias-iin',
  templateUrl: './transferencias.page.html',
  styleUrls: ['./transferencias.page.scss']
})
export class TransferenciasIinPage implements OnInit, OnDestroy {
  readonly porPagina = 50;
  catalogos: IinCatalogos | null = null;
  puedeEscribir = false;
  puedeSupervisar = false;

  cargando = true;
  filas: IinTransferenciaResumen[] = [];
  total = 0;
  pagina = 1;
  almacenFiltro: number | '' = '';
  desde = '';
  hasta = '';
  descargando: number | null = null;

  abierto = false;
  guardando = false;
  f = this.formularioVacio();
  lineas: Linea[] = [];

  consulta = '';
  resultados: IinProducto[] = [];
  buscando = false;
  mostrarResultados = false;

  private producto$ = new Subject<string>();
  private sub = new Subscription();

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void {
    this.puedeEscribir = this.api.puedeEscribir;
    this.puedeSupervisar = this.api.puedeSupervisar;
    this.api.catalogos().subscribe({ next: c => { this.catalogos = c; this.f.origen_id = c.almacen_defecto_id; } });
    this.sub.add(this.producto$.pipe(debounceTime(300), distinctUntilChanged(), switchMap(q => {
      if (q.length < 2) { this.resultados = []; this.buscando = false; return of(null); }
      this.buscando = true;
      return this.api.buscarProductos(q);
    })).subscribe({ next: r => { if (r) { this.resultados = r; } this.buscando = false; }, error: () => { this.buscando = false; } }));
    this.cargar();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }

  private formularioVacio() {
    return { fecha: new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }), origen_id: null as number | null, destino_id: null as number | null, observaciones: '' };
  }

  get destinos(): { id: number; nombre: string }[] { return (this.catalogos?.almacenes_destino ?? []).filter(a => a.id !== this.f.origen_id); }

  cargar(): void {
    this.cargando = true;
    this.api.transferencias({ almacen_id: this.almacenFiltro, desde: this.desde, hasta: this.hasta, pagina: this.pagina, por_pagina: this.porPagina }).subscribe({
      next: r => { this.filas = r.items; this.total = r.total; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar el historial'); }
    });
  }
  filtrar(): void { this.pagina = 1; this.cargar(); }
  cambiarPagina(p: number): void { this.pagina = p; this.cargar(); }

  descargar(f: IinTransferenciaResumen): void {
    this.descargando = f.id;
    this.api.transferencia(f.id).subscribe({
      next: async d => { try { await this.pdf.notaTransferencia(d); } finally { this.descargando = null; } },
      error: () => { this.descargando = null; this.toast.error('No se pudo generar la nota'); }
    });
  }

  async anular(f: IinTransferenciaResumen): Promise<void> {
    const alerta = await this.alertas.create({
      header: `Anular transferencia N.º ${f.numero}`,
      message: `El stock vuelve a ${f.origen} y se retira de ${f.destino}. Solo es posible si el stock llegado no se usó.`,
      inputs: [{ name: 'motivo', type: 'textarea', placeholder: 'Motivo de la anulación (mín. 5 caracteres)' }],
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Anular', role: 'confirm' }]
    });
    await alerta.present();
    const r = await alerta.onDidDismiss();
    if (r.role !== 'confirm') { return; }
    const motivo = String(r.data?.values?.motivo ?? '').trim();
    if (motivo.length < 5) { this.toast.advertencia('Escribe el motivo de la anulación'); return; }
    this.api.anularTransferencia(f.id, motivo).subscribe({
      next: () => { this.toast.exito(`Transferencia N.º ${f.numero} anulada`); this.cargar(); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo anular la transferencia')
    });
  }

  abrir(): void {
    this.f = this.formularioVacio(); this.f.origen_id = this.catalogos?.almacen_defecto_id ?? null;
    this.lineas = []; this.consulta = ''; this.resultados = []; this.abierto = true;
  }
  alCambiarOrigen(): void {
    if (this.f.destino_id === this.f.origen_id) { this.f.destino_id = null; }
    if (this.lineas.length) { this.lineas = []; this.toast.info('Se vació la lista: los lotes son del almacén de origen anterior'); }
  }

  alBuscarProducto(v: string): void { this.consulta = v; this.mostrarResultados = true; this.producto$.next(v.trim()); }
  agregar(p: IinProducto): void {
    this.consulta = ''; this.resultados = []; this.mostrarResultados = false;
    this.api.lotesDeProducto(p.id, this.f.origen_id).subscribe({
      next: lotes => {
        if (!lotes.length) { this.toast.advertencia(`${p.nombre} no tiene stock en el almacén de origen`); return; }
        this.lineas.push({ producto: p, lotes, loteId: lotes[0].id, cantidad: null });
      },
      error: () => this.toast.error('No se pudieron cargar los lotes')
    });
  }
  quitar(i: number): void { this.lineas.splice(i, 1); }
  lote(l: Linea): IinLoteDisponible | undefined { return l.lotes.find(x => x.id === l.loteId); }
  etiquetaLote(x: IinLoteDisponible): string {
    return `${x.codigo_lote} · vence ${x.fecha_vencimiento ? x.fecha_vencimiento.split('-').reverse().join('/') : 'N/A'} · disp. ${x.cantidad_actual}`;
  }
  private pedidoDelLote(id: number | null): number { return this.lineas.filter(l => l.loteId === id).reduce((s, l) => s + (Number(l.cantidad) || 0), 0); }
  importe(l: Linea): number { return Math.round((Number(l.cantidad) || 0) * (this.lote(l)?.precio_unitario ?? 0) * 100) / 100; }
  get totalImporte(): number { return this.lineas.reduce((s, l) => s + this.importe(l), 0); }

  guardar(): void {
    if (!this.f.origen_id || !this.f.destino_id) { this.toast.advertencia('Selecciona el almacén de origen y el de destino'); return; }
    if (!this.lineas.length) { this.toast.advertencia('Agrega al menos un producto'); return; }
    for (const [i, l] of this.lineas.entries()) {
      const n = Number(l.cantidad); const x = this.lote(l);
      if (!Number.isInteger(n) || n < 1) { this.toast.advertencia(`Ítem ${i + 1}: la cantidad debe ser un entero mayor que 0`); return; }
      if (!x || this.pedidoDelLote(l.loteId) > x.cantidad_actual) { this.toast.advertencia(`Ítem ${i + 1}: stock insuficiente en el lote (disponible ${x?.cantidad_actual ?? 0})`); return; }
    }
    this.guardando = true;
    this.api.crearTransferencia({
      fecha: this.f.fecha, origen_id: this.f.origen_id, destino_id: this.f.destino_id, observaciones: this.f.observaciones,
      detalle: this.lineas.map(l => ({ lote_id: l.loteId as number, cantidad: Number(l.cantidad) }))
    }).subscribe({
      next: r => {
        this.guardando = false; this.abierto = false; this.toast.exito(`Transferencia N.º ${r.numero} registrada`);
        this.pagina = 1; this.cargar();
        this.api.transferencia(r.transferencia_id).subscribe({ next: d => this.pdf.notaTransferencia(d) });
      },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar la transferencia'); }
    });
  }
}
