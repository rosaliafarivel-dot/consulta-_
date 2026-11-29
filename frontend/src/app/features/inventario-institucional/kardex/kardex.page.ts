import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import { IinCatalogos, IinKardexFila } from '../../../core/models/inventario-institucional.model';

/** Movimientos (ingresos y salidas por lote). Sin filtros muestra solo los 10 últimos; con filtros, hasta 300. */
@Component({
  standalone: false,
  selector: 'app-kardex-iin',
  templateUrl: './kardex.page.html',
  styleUrls: ['./kardex.page.scss']
})
export class KardexIinPage implements OnInit, OnDestroy {
  readonly porPagina = 50;
  cargando = true;
  filas: IinKardexFila[] = [];
  buscar = '';
  almacenId: number | '' = '';
  catalogos: IinCatalogos | null = null;
  procedencia = '';
  tipo = '';
  desde = '';
  hasta = '';
  pagina = 1;

  private busqueda$ = new Subject<string>();
  private sub = new Subscription();

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService) {}

  ngOnInit(): void {
    this.api.catalogos().subscribe({ next: c => this.catalogos = c });
    this.sub.add(this.busqueda$.pipe(debounceTime(350), distinctUntilChanged()).subscribe(() => this.filtrar()));
    this.cargar();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }

  etiquetaTipo(t: string): string {
    return ({ INGRESO: 'Ingreso', SALIDA: 'Salida', BAJA: 'Baja', TRANSF_ENT: 'Transf. entrada', TRANSF_SAL: 'Transf. salida', REEMBOLSO_INGRESO: 'Ingreso de reembolso', EGRESO_REEMBOLSO: 'Egreso de reembolso' } as Record<string, string>)[t] ?? t;
  }

  get hayFiltros(): boolean { return !!(this.almacenId || this.buscar.trim() || this.procedencia.trim() || this.tipo || this.desde || this.hasta); }
  get visibles(): IinKardexFila[] { return this.filas.slice((this.pagina - 1) * this.porPagina, this.pagina * this.porPagina); }

  alEscribir(v: string): void { this.buscar = v; this.busqueda$.next(v.trim() + '|' + this.procedencia.trim()); }
  alEscribirProcedencia(v: string): void { this.procedencia = v; this.busqueda$.next(this.buscar.trim() + '|' + v.trim()); }
  filtrar(): void { this.pagina = 1; this.cargar(); }
  limpiar(): void { this.almacenId = ''; this.buscar = ''; this.procedencia = ''; this.tipo = ''; this.desde = ''; this.hasta = ''; this.filtrar(); }

  cargar(): void {
    this.cargando = true;
    this.api.kardex({ almacen_id: this.almacenId, buscar: this.buscar.trim(), procedencia: this.procedencia.trim(), tipo: this.tipo, fecha_desde: this.desde, fecha_hasta: this.hasta }).subscribe({
      next: f => { this.filas = f; this.cargando = false; },
      error: err => { this.cargando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar el kardex'); }
    });
  }

  private filtrosTexto(): string {
    return [this.buscar && `Producto: ${this.buscar}`, this.procedencia && `Procedencia/destino: ${this.procedencia}`, this.tipo && `Tipo: ${this.tipo}`,
      this.desde && `Desde ${this.desde}`, this.hasta && `Hasta ${this.hasta}`].filter(Boolean).join(' · ') || 'Últimos movimientos';
  }
  exportarPdf(): void { void this.pdf.kardex(this.filas, this.filtrosTexto()); }
  exportarExcel(): void {
    this.pdf.csv(`kardex-${new Date().toISOString().slice(0, 10)}`,
      ['Fecha', 'Tipo', 'Almacén', 'Referencia', 'Documento', 'Partida', 'LINAME', 'Producto', 'Forma', 'Procedencia / destino', 'Lote', 'Vencimiento', 'Cantidad', 'Precio unitario', 'Total', 'Registró'],
      this.filas.map(f => [f.fecha ?? '', f.tipo, f.almacen, f.referencia, f.documento ?? '', f.partida ?? '', f.codigo, f.producto, f.forma ?? '', f.procedencia ?? '', f.lote, f.vencimiento ?? '',
        f.cantidad, f.precio_unitario, f.total, f.usuario ?? '']));
  }
}
