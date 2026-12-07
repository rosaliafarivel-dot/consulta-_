import { Component } from '@angular/core';
import { AccionTabla, ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedProducto } from '../../../../core/models/almacen-medicamentos.model';
import { OpcionGlassSelect } from '../../components/glass-select/glass-select.component';

interface ItemReembolsoBorrador {
  productoId: number;
  productoNombre: string;
  codigoLoteReferencia: string;
  fechaFactura: string;
  cantidad: number;
  precioUnitario: number;
  importe: number;
}

@Component({
  standalone: false,
  selector: 'app-alm-med-reembolsos',
  templateUrl: './reembolsos.page.html',
  styleUrls: ['./reembolsos.page.scss'],
})
export class ReembolsosPage {
  numeroNota = 'N.º —-RMB';
  fechaIngreso = this.almService.hoy;
  almacen = this.almService.almacenInicial;
  proveedorNombre = 'VARIOS PACIENTES';
  recibidoPor = '';
  observacion = '';

  productos: AlmMedProducto[] = [];
  buscandoProductos = false;

  get opcionesProductos(): OpcionGlassSelect[] {
    return this.productos.map((p) => ({
      valor: p.id,
      etiqueta: `${p.codigo} — ${p.nombre} ${p.concentracion || ''}`.trim(),
      subetiqueta: p.formaFarmaceutica || undefined,
    }));
  }
  nuevoProductoId: number | null = null;
  nuevaFacturaRef = '';
  nuevaFechaFactura = this.almService.hoy;
  nuevaCantidad = 1;
  nuevoPrecioUnitario = 0;

  items: ItemReembolsoBorrador[] = [];
  procesando = false;
  mensaje = '';
  error = '';

  columnasItems: ColumnaTabla[] = [
    { clave: 'productoNombre', titulo: 'Medicamento' },
    { clave: 'codigoLoteReferencia', titulo: 'Ref. Factura / Paciente' },
    { clave: 'cantidad', titulo: 'Cant.', alineacion: 'end', numerico: true },
    { clave: 'precioFmt', titulo: 'P. Unit. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'importeFmt', titulo: 'Importe (Bs.)', alineacion: 'end', numerico: true },
  ];

  columnasCpp: ColumnaTabla[] = [
    { clave: 'productoNombre', titulo: 'Medicamento Consolidado' },
    { clave: 'cantidadTotal', titulo: 'Cant. Total', alineacion: 'end', numerico: true },
    { clave: 'cppFmt', titulo: 'CPP Calculado (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'importeTotalFmt', titulo: 'Total Consolidado (Bs.)', alineacion: 'end', numerico: true },
  ];

  accionesItems: AccionTabla[] = [
    { id: 'eliminar', icono: 'trash-outline', titulo: 'Quitar línea', tono: 'danger' },
  ];

  constructor(private almService: AlmacenMedicamentosService) {}

  ionViewWillEnter(): void {
    if (!this.nuevoProductoId) this.buscarProductosRemoto('');
    this.actualizarCorrelativo();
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

  get filasItems(): Record<string, any>[] {
    return this.items.map((it, idx) => ({
      ...it,
      _idx: idx,
      precioFmt: it.precioUnitario.toFixed(4),
      importeFmt: it.importe.toFixed(2),
    }));
  }

  get filasConsolidadoCpp(): Record<string, any>[] {
    const mapa = new Map<number, { productoNombre: string; cantidadTotal: number; importeTotal: number }>();
    for (const it of this.items) {
      const actual = mapa.get(it.productoId) || {
        productoNombre: it.productoNombre,
        cantidadTotal: 0,
        importeTotal: 0,
      };
      actual.cantidadTotal += it.cantidad;
      actual.importeTotal += it.importe;
      mapa.set(it.productoId, actual);
    }
    return Array.from(mapa.values()).map((g) => ({
      productoNombre: g.productoNombre,
      cantidadTotal: g.cantidadTotal,
      cppFmt: (g.cantidadTotal > 0 ? g.importeTotal / g.cantidadTotal : 0).toFixed(6),
      importeTotalFmt: g.importeTotal.toFixed(2),
    }));
  }

  actualizarCorrelativo(): void {
    this.almService.siguienteNumeroIngreso(this.fechaIngreso, 'reembolso').subscribe((res) => {
      this.numeroNota = res.numeroNota;
    });
  }

  agregarItem(): void {
    this.error = '';
    const prod = this.productos.find((p) => p.id === Number(this.nuevoProductoId));
    if (!prod || this.nuevaCantidad <= 0) {
      this.error = 'Seleccione medicamento y cantidad válida.';
      return;
    }
    const importe = Math.round(this.nuevaCantidad * this.nuevoPrecioUnitario * 100) / 100;
    this.items = [
      ...this.items,
      {
        productoId: prod.id,
        productoNombre: `${prod.codigo} - ${prod.nombre}`,
        codigoLoteReferencia: this.nuevaFacturaRef.trim() || `FAC-${this.items.length + 1}`,
        fechaFactura: this.nuevaFechaFactura || this.fechaIngreso,
        cantidad: Number(this.nuevaCantidad),
        precioUnitario: Number(this.nuevoPrecioUnitario),
        importe,
      },
    ];
    this.nuevaFacturaRef = '';
    this.nuevaCantidad = 1;
    this.nuevoPrecioUnitario = 0;
  }

  onAccionItem(ev: { accion: string; fila: Record<string, any> }): void {
    if (ev.accion === 'eliminar') {
      this.items = this.items.filter((_, i) => i !== Number(ev.fila['_idx']));
    }
  }

  procesar(): void {
    this.error = '';
    this.mensaje = '';
    if (this.items.length === 0) {
      this.error = 'Agregue al menos una factura de reembolso.';
      return;
    }

    this.procesando = true;
    this.almService
      .procesarReembolso({
        proveedor: { nombre: this.proveedorNombre.trim() || 'VARIOS PACIENTES' },
        ingreso: {
          almacen: this.almacen,
          fechaIngreso: this.fechaIngreso,
          recibidoPor: this.recibidoPor || 'Encargado de Almacén',
          observacion: this.observacion || null,
        },
        items: this.items.map((it) => ({
          productoId: it.productoId,
          codigoLoteReferencia: it.codigoLoteReferencia,
          cantidad: it.cantidad,
          precioUnitario: it.precioUnitario,
        })),
      })
      .subscribe({
        next: (res) => {
          this.mensaje = `Reembolso procesado: Ingreso ${res.ingreso.numeroNota} y Egreso consolidado N.º ${res.salida.numeroSalida}.`;
          this.items = [];
          this.observacion = '';
          this.procesando = false;
          this.actualizarCorrelativo();
        },
        error: (err) => {
          this.error = err?.error?.error?.message || 'Error al procesar el reembolso.';
          this.procesando = false;
        },
      });
  }
}
