import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { IinCatalogos, IinIngresoResumen, IinProducto } from '../../../core/models/inventario-institucional.model';

interface Linea { producto: IinProducto; lote: string; vencimiento: string; cantidad: number | null; precio: number | null; }

const TIPOS: Record<string, string> = {
  compra_local: 'Compra local', transferencia: 'Transferencia', transferencia_regional: 'Transferencia regional', donacion: 'DonaciÃ³n',
  devolucion: 'DevoluciÃ³n', otro: 'Otro', apertura: 'Apertura de inventario'
};

/** Historial de notas de ingreso y registro de una nueva (productos con lote, cantidad y precio). */
@Component({
  standalone: false,
  selector: 'app-ingresos-iin',
  templateUrl: './ingresos.page.html',
  styleUrls: ['./ingresos.page.scss']
})
export class IngresosIinPage implements OnInit, OnDestroy {
  readonly porPagina = 50;
  catalogos: IinCatalogos | null = null;
  puedeEscribir = false;

  // Historial
  cargando = true;
  filas: IinIngresoResumen[] = [];
  total = 0;
  pagina = 1;
  buscar = '';
  desde = '';
  hasta = '';
  descargando: number | null = null;

  // Formulario
  abierto = false;
  guardando = false;
  numeroNota = '';
  proveedores: OpcionBuscable[] = [];
  proveedorId: number | null = null;
  nuevoProveedor = '';
  tipos: OpcionBuscable[] = [];
  f = this.formularioVacio();
  lineas: Linea[] = [];

  // Buscador de productos (remoto: el catÃ¡logo tiene miles)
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
    this.api.catalogos().subscribe({ next: c => { this.catalogos = c; this.tipos = c.tipos_ingreso.map(t => ({ valor: t, etiqueta: TIPOS[t] ?? t })); this.f.almacen_id = c.almacen_defecto_id ?? 0; } });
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
    return { almacen_id: 0, fecha_ingreso: hoy, tipo_ingreso: 'compra_local', numero_remision: '', numero_factura: '', numero_orden_compra: '', recibido_por: '', observacion: '' };
  }

  etiquetaTipo(t: string): string { return TIPOS[t] ?? t; }

  // â”€â”€ Historial â”€â”€
  alEscribir(v: string): void { this.buscar = v; this.busqueda$.next(v.trim()); }
  cargar(): void {
    this.cargando = true;
    this.api.ingresos({ buscar: this.buscar.trim(), desde: this.desde, hasta: this.hasta, pagina: this.pagina, por_pagina: this.porPagina }).subscribe({
      next: r => { this.filas = r.items; this.total = r.total; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar el historial'); }
    });
  }
  filtrarFechas(): void { this.pagina = 1; this.cargar(); }
  cambiarPagina(p: number): void { this.pagina = p; this.cargar(); }

  descargar(f: IinIngresoResumen): void {
    this.descargando = f.id;
    this.api.ingreso(f.id).subscribe({
      next: async d => { try { await this.pdf.notaIngreso(d); } finally { this.descargando = null; } },
      error: () => { this.descargando = null; this.toast.error('No se pudo generar la nota'); }
    });
  }

  // â”€â”€ Formulario â”€â”€
  abrir(): void {
    this.f = this.formularioVacio(); this.f.almacen_id = this.catalogos?.almacen_defecto_id ?? 0;
    this.lineas = []; this.proveedorId = null; this.nuevoProveedor = ''; this.consulta = ''; this.resultados = []; this.abierto = true;
    this.api.siguienteNumeroIngreso().subscribe({ next: r => this.numeroNota = r.numero_nota });
    this.api.proveedores().subscribe({ next: p => this.proveedores = p.map(x => ({ valor: x.id, etiqueta: x.nombre, detalle: x.telefono })) });
  }

  crearProveedor(): void {
    const nombre = this.nuevoProveedor.trim();
    if (!nombre) { return; }
    this.api.crearProveedor({ nombre }).subscribe({
      next: p => { this.proveedores = [...this.proveedores, { valor: p.id, etiqueta: p.nombre }].sort((a, b) => a.etiqueta.localeCompare(b.etiqueta)); this.proveedorId = p.id; this.nuevoProveedor = ''; this.toast.exito('Proveedor agregado'); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo agregar el proveedor')
    });
  }

  alBuscarProducto(v: string): void { this.consulta = v; this.mostrarResultados = true; this.producto$.next(v.trim()); }
  agregar(p: IinProducto): void {
    this.lineas.push({ producto: p, lote: '', vencimiento: '', cantidad: null, precio: null });
    this.consulta = ''; this.resultados = []; this.mostrarResultados = false;
  }
  quitar(i: number): void { this.lineas.splice(i, 1); }
  importe(l: Linea): number { return Math.round((Number(l.cantidad) || 0) * (Number(l.precio) || 0) * 100) / 100; }
  get totalImporte(): number { return this.lineas.reduce((s, l) => s + this.importe(l), 0); }

  guardar(): void {
    if (!this.proveedorId) { this.toast.advertencia('Selecciona el proveedor / procedencia'); return; }
    if (!this.f.recibido_por.trim()) { this.toast.advertencia('Indica quiÃ©n recibe'); return; }
    if (!this.lineas.length) { this.toast.advertencia('Agrega al menos un producto'); return; }
    for (const [i, l] of this.lineas.entries()) {
      const n = Number(l.cantidad); const p = Number(l.precio);
      if (!l.lote.trim()) { this.toast.advertencia(`Ãtem ${i + 1}: falta el lote`); return; }
      if (!Number.isInteger(n) || n < 1) { this.toast.advertencia(`Ãtem ${i + 1}: la cantidad debe ser un entero mayor que 0`); return; }
      if (l.precio === null || !Number.isFinite(p) || p < 0) { this.toast.advertencia(`Ãtem ${i + 1}: indica el precio unitario`); return; }
    }
    this.guardando = true;
    this.api.crearIngreso({
      proveedor: { id: this.proveedorId },
      ingreso: { ...this.f },
      items: this.lineas.map(l => ({ producto_id: l.producto.id, lote: { codigo_lote: l.lote.trim(), fecha_vencimiento: l.vencimiento || null }, cantidad: Number(l.cantidad), precio_unitario: Number(l.precio) }))
    }).subscribe({
      next: r => {
        this.guardando = false; this.abierto = false; this.toast.exito(`${r.numero_nota} registrada con ${r.items} Ã­tem(s)`);
        this.pagina = 1; this.cargar();
        this.api.ingreso(r.ingreso_id).subscribe({ next: d => this.pdf.notaIngreso(d) });
      },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar el ingreso'); }
    });
  }
}

