import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { IinCatalogos, IinProducto, IinReembolso } from '../../../core/models/inventario-institucional.model';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';

interface Linea { producto: IinProducto; referencia: string; cantidad: number | null; precio: number | null; }

@Component({ standalone: false, selector: 'app-reembolsos-iin', templateUrl: './reembolsos.page.html', styleUrls: ['./reembolsos.page.scss'] })
export class ReembolsosIinPage implements OnInit, OnDestroy {
  catalogos: IinCatalogos | null = null;
  filas: IinReembolso[] = [];
  total = 0;
  pagina = 1;
  buscar = '';
  desde = '';
  hasta = '';
  cargando = false;
  guardando = false;
  abierto = false;
  detalle: IinReembolso | null = null;
  fecha = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
  almacenId = 0;
  responsable = '';
  observacion = 'Reembolso mensual de compras externas de medicamentos realizadas por pacientes.';
  consulta = '';
  resultados: IinProducto[] = [];
  buscando = false;
  mostrarResultados = false;
  lineas: Linea[] = [];
  private q$ = new Subject<string>();
  private productos$ = new Subject<string>();
  private subs = new Subscription();

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService) {}

  ngOnInit(): void {
    this.api.catalogos().subscribe({ next: c => { this.catalogos = c; this.almacenId = c.almacen_defecto_id ?? 0; } });
    this.subs.add(this.q$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => { this.pagina = 1; this.cargar(); }));
    this.subs.add(this.productos$.pipe(debounceTime(300), distinctUntilChanged(), switchMap(q => {
      if (q.length < 2) { this.resultados = []; this.buscando = false; return of(null); }
      this.buscando = true; return this.api.buscarProductos(q);
    })).subscribe({ next: r => { if (r) this.resultados = r; this.buscando = false; }, error: () => { this.buscando = false; } }));
    this.cargar();
  }
  ngOnDestroy(): void { this.subs.unsubscribe(); }
  cargar(): void {
    this.cargando = true;
    this.api.reembolsos({ buscar: this.buscar.trim(), desde: this.desde, hasta: this.hasta, pagina: this.pagina, por_pagina: 30 }).subscribe({
      next: r => { this.filas = r.items; this.total = r.total; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudieron cargar los reembolsos'); }
    });
  }
  alBuscar(v: string): void { this.buscar = v; this.q$.next(v.trim()); }
  abrir(): void { this.abierto = true; this.detalle = null; this.lineas = []; this.consulta = ''; this.responsable = ''; this.observacion = 'Reembolso mensual de compras externas de medicamentos realizadas por pacientes.'; this.fecha = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }); this.almacenId = this.catalogos?.almacen_defecto_id ?? 0; }
  buscarProducto(v: string): void { this.consulta = v; this.mostrarResultados = true; this.productos$.next(v.trim()); }
  agregar(p: IinProducto): void { this.lineas.push({ producto: p, referencia: '', cantidad: null, precio: null }); this.consulta = ''; this.resultados = []; this.mostrarResultados = false; }
  quitar(i: number): void { this.lineas.splice(i, 1); }
  importe(l: Linea): number { return Math.round((Number(l.cantidad) || 0) * (Number(l.precio) || 0) * 100) / 100; }
  get totalImporte(): number { return this.lineas.reduce((s, l) => s + this.importe(l), 0); }
  guardar(): void {
    if (!this.almacenId || !this.fecha || !this.responsable.trim() || !this.lineas.length) { this.toast.advertencia('Completa fecha, almacén, responsable y agrega al menos una factura.'); return; }
    for (const [i, l] of this.lineas.entries()) {
      if (!l.referencia.trim()) { this.toast.advertencia(`Factura ${i + 1}: escribe el nombre del paciente o número de factura.`); return; }
      if (!Number.isInteger(Number(l.cantidad)) || Number(l.cantidad) < 1) { this.toast.advertencia(`Factura ${i + 1}: la cantidad debe ser mayor que cero.`); return; }
      if (l.precio === null || !Number.isFinite(Number(l.precio)) || Number(l.precio) < 0) { this.toast.advertencia(`Factura ${i + 1}: indica el precio unitario.`); return; }
    }
    this.guardando = true;
    this.api.crearReembolso({ almacen_id: this.almacenId, fecha: this.fecha, responsable: this.responsable.trim(), observacion: this.observacion.trim(),
      items: this.lineas.map(l => ({ producto_id: l.producto.id, referencia: l.referencia.trim(), cantidad: Number(l.cantidad), precio_unitario: Number(l.precio) })) }).subscribe({
      next: r => { this.guardando = false; this.abierto = false; this.toast.exito(`${r.numero} registrado. El stock físico del almacén no fue modificado.`); this.cargar(); this.imprimir(r); },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudo guardar el reembolso'); }
    });
  }
  abrirDetalle(r: IinReembolso): void { this.detalle = r; this.api.reembolso(r.id).subscribe({ next: d => this.detalle = d, error: () => this.toast.error('No se pudo abrir el comprobante') }); }
  imprimir(r: IinReembolso = this.detalle!): void { if (r) this.pdf.notaReembolso(r); }
  cambiarPagina(p: number): void { this.pagina = p; this.cargar(); }
}
