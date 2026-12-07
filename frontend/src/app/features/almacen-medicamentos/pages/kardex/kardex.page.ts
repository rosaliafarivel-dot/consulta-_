import { Component } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import {
  AlmMedMovimientoKardex,
  AlmMedProducto,
  AlmMedProveedor,
  AlmMedUnidadDestino,
} from '../../../../core/models/almacen-medicamentos.model';
import { OpcionGlassSelect } from '../../components/glass-select/glass-select.component';

@Component({
  standalone: false,
  selector: 'app-alm-med-kardex',
  templateUrl: './kardex.page.html',
  styleUrls: ['./kardex.page.scss'],
})
export class KardexPage {
  buscar = '';
  procedencia = '';
  tipo = '';
  fechaDesde = '';
  fechaHasta = '';
  movimientos: AlmMedMovimientoKardex[] = [];
  productos: AlmMedProducto[] = [];
  proveedores: AlmMedProveedor[] = [];
  unidades: AlmMedUnidadDestino[] = [];
  buscandoProductos = false;
  cargando = false;

  readonly opcionesTipo: OpcionGlassSelect[] = [
    { valor: '', etiqueta: 'Todos' },
    { valor: 'INGRESO', etiqueta: 'Ingreso regular' },
    { valor: 'SALIDA', etiqueta: 'Salida regular' },
    { valor: 'REEMBOLSO_INGRESO', etiqueta: 'Ingreso reembolso' },
    { valor: 'EGRESO_REEMBOLSO', etiqueta: 'Egreso reembolso (CPP)' },
  ];

  columnas: ColumnaTabla[] = [
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'tipo', titulo: 'Tipo' },
    { clave: 'referencia', titulo: 'Referencia' },
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'producto', titulo: 'Producto' },
    { clave: 'procedencia', titulo: 'Proveedor / Destino' },
    { clave: 'lote', titulo: 'Lote' },
    { clave: 'cantidad', titulo: 'Cant.', alineacion: 'end', numerico: true },
    { clave: 'precioFmt', titulo: 'P. Unit.', alineacion: 'end', numerico: true },
    { clave: 'totalFmt', titulo: 'Total (Bs.)', alineacion: 'end', numerico: true },
  ];

  constructor(private almService: AlmacenMedicamentosService) {}

  ionViewWillEnter(): void {
    this.buscarProductosRemoto('');
    this.cargarCatalogosProcedencia();
    this.cargar();
  }

  buscarProductosRemoto(termino: string): void {
    this.buscandoProductos = true;
    this.almService.listarProductos(termino, 100).subscribe({
      next: (p) => {
        this.productos = p;
        this.buscandoProductos = false;
      },
      error: () => (this.buscandoProductos = false),
    });
  }

  cargarCatalogosProcedencia(): void {
    forkJoin({
      proveedores: this.almService.listarProveedores(),
      unidades: this.almService.listarUnidadesDestino(),
    }).subscribe({
      next: ({ proveedores, unidades }) => {
        this.proveedores = proveedores;
        this.unidades = unidades;
      },
    });
  }

  get opcionesProductos(): OpcionGlassSelect[] {
    return [
      { valor: '', etiqueta: 'Todos' },
      ...this.productos.map((p) => ({
        valor: p.codigo,
        etiqueta: `${p.codigo} — ${p.nombre}`,
      })),
    ];
  }

  get opcionesProcedencia(): OpcionGlassSelect[] {
    const provs = this.proveedores.map((pr) => ({
      valor: pr.nombre,
      etiqueta: `${pr.nombre} (Proveedor)`,
    }));
    const dests = this.unidades.map((u) => ({
      valor: u.nombre,
      etiqueta: `${u.nombre} (Destino)`,
    }));
    return [{ valor: '', etiqueta: 'Todos' }, ...provs, ...dests];
  }

  get filas(): Record<string, any>[] {
    return this.movimientos.map((m) => ({
      ...m,
      fecha: m.fecha || '—',
      procedencia: m.procedencia || '—',
      lote: m.lote || '—',
      precioFmt: Number(m.precioUnitario).toFixed(4),
      totalFmt: Number(m.total).toFixed(2),
    }));
  }

  cargar(): void {
    this.cargando = true;
    this.almService
      .listarKardex({
        buscar: this.buscar,
        procedencia: this.procedencia,
        tipo: this.tipo,
        fecha_desde: this.fechaDesde,
        fecha_hasta: this.fechaHasta,
      })
      .subscribe({
        next: (data) => {
          this.movimientos = data;
          this.cargando = false;
        },
        error: () => (this.cargando = false),
      });
  }

  exportarPdf(): void {
    this.almService
      .descargarArchivo('/reportes/kardex/pdf', {
        buscar: this.buscar,
        procedencia: this.procedencia,
        tipo: this.tipo,
        fecha_desde: this.fechaDesde,
        fecha_hasta: this.fechaHasta,
      })
      .subscribe((blob) => this.almService.guardarBlob(blob, 'kardex-almacen-medicamentos.pdf'));
  }
}
