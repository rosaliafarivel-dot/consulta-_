import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AccionTabla, ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedProducto, AlmMedProveedor } from '../../../../core/models/almacen-medicamentos.model';

interface ItemIngresoBorrador {
  id?: number;
  productoId: number;
  productoNombre: string;
  codigoLote: string;
  fechaVencimiento: string;
  cantidad: number;
  precioUnitario: number;
  importeTotal: number;
}

@Component({
  standalone: false,
  selector: 'app-alm-med-ingresos',
  templateUrl: './ingresos.page.html',
  styleUrls: ['./ingresos.page.scss'],
})
export class IngresosPage implements OnInit {
  editandoId: number | null = null;
  numeroNota = 'N.º —';
  fechaIngreso = new Date().toISOString().slice(0, 10);
  almacen = 'REGIONAL LA PAZ';
  tipoIngreso = 'compra_local';
  proveedorNombre = '';
  numeroRemision = '';
  numeroFactura = '';
  numeroOrdenCompra = '';
  recibidoPor = '';
  observacion = '';

  productos: AlmMedProducto[] = [];
  proveedores: AlmMedProveedor[] = [];

  nuevoProductoId: number | null = null;
  nuevoCodigoLote = '';
  nuevaFechaVencimiento = '';
  nuevaCantidad = 1;
  nuevoPrecioUnitario = 0;

  items: ItemIngresoBorrador[] = [];
  guardando = false;
  mensaje = '';
  error = '';

  columnasItems: ColumnaTabla[] = [
    { clave: 'productoNombre', titulo: 'Producto' },
    { clave: 'codigoLote', titulo: 'Lote' },
    { clave: 'fechaVencimiento', titulo: 'Vencimiento' },
    { clave: 'cantidad', titulo: 'Cant.', alineacion: 'end', numerico: true },
    { clave: 'precioUnitarioFmt', titulo: 'P. Unit. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'importeTotalFmt', titulo: 'Importe (Bs.)', alineacion: 'end', numerico: true },
  ];

  accionesItems: AccionTabla[] = [
    { id: 'eliminar', icono: 'trash-outline', titulo: 'Quitar ítem', tono: 'danger' },
  ];

  constructor(
    private almService: AlmacenMedicamentosService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.almService.listarProductos().subscribe((p) => (this.productos = p));
    this.almService.listarProveedores().subscribe((p) => (this.proveedores = p));

    const editar = Number(this.route.snapshot.queryParamMap.get('editar') || 0);
    if (editar > 0) {
      this.cargarParaEdicion(editar);
    } else {
      this.actualizarCorrelativo();
    }
  }

  get filasItems(): Record<string, any>[] {
    return this.items.map((it, idx) => ({
      ...it,
      _idx: idx,
      fechaVencimiento: it.fechaVencimiento || 'Sin venc.',
      precioUnitarioFmt: Number(it.precioUnitario).toFixed(4),
      importeTotalFmt: Number(it.importeTotal).toFixed(2),
    }));
  }

  get totalGeneral(): number {
    return this.items.reduce((acc, it) => acc + it.importeTotal, 0);
  }

  actualizarCorrelativo(): void {
    if (this.editandoId) return;
    this.almService.siguienteNumeroIngreso(this.fechaIngreso, this.tipoIngreso).subscribe((res) => {
      this.numeroNota = res.numeroNota;
    });
  }

  cargarParaEdicion(id: number): void {
    this.almService.obtenerIngreso(id).subscribe({
      next: (ing) => {
        this.editandoId = ing.id;
        this.numeroNota = ing.numeroNota;
        this.fechaIngreso = ing.fechaIngreso;
        this.almacen = ing.almacen;
        this.tipoIngreso = ing.tipoIngreso;
        this.proveedorNombre = ing.proveedor?.nombre || '';
        this.numeroRemision = ing.numeroRemision || '';
        this.numeroFactura = ing.numeroFactura || '';
        this.numeroOrdenCompra = ing.numeroOrdenCompra || '';
        this.recibidoPor = ing.recibidoPor || '';
        this.observacion = ing.observacion || '';
        this.items = (ing.lotes || []).map((l: any) => ({
          id: l.id,
          productoId: l.productoId,
          productoNombre: `${l.producto?.codigo || ''} - ${l.producto?.nombre || ''}`.trim(),
          codigoLote: l.codigoLote,
          fechaVencimiento: l.fechaVencimiento ? String(l.fechaVencimiento).slice(0, 10) : '',
          cantidad: Number(l.cantidadInicial),
          precioUnitario: Number(l.precioUnitario),
          importeTotal: Number(l.importeTotal),
        }));
      },
      error: (err) => (this.error = err?.error?.error?.message || 'No se pudo cargar la nota de ingreso'),
    });
  }

  agregarItem(): void {
    this.error = '';
    const prod = this.productos.find((p) => p.id === Number(this.nuevoProductoId));
    if (!prod) {
      this.error = 'Seleccione un producto válido.';
      return;
    }
    if (!this.nuevaCantidad || this.nuevaCantidad <= 0) {
      this.error = 'La cantidad debe ser mayor a cero.';
      return;
    }

    const importe = Math.round(this.nuevaCantidad * this.nuevoPrecioUnitario * 100) / 100;
    this.items = [
      ...this.items,
      {
        productoId: prod.id,
        productoNombre: `${prod.codigo} - ${prod.nombre}`,
        codigoLote: this.nuevoCodigoLote.trim() || 'S/L',
        fechaVencimiento: this.nuevaFechaVencimiento,
        cantidad: Number(this.nuevaCantidad),
        precioUnitario: Number(this.nuevoPrecioUnitario),
        importeTotal: importe,
      },
    ];

    this.nuevoProductoId = null;
    this.nuevoCodigoLote = '';
    this.nuevaFechaVencimiento = '';
    this.nuevaCantidad = 1;
    this.nuevoPrecioUnitario = 0;
  }

  onAccionItem(ev: { accion: string; fila: Record<string, any> }): void {
    if (ev.accion === 'eliminar') {
      const idx = Number(ev.fila['_idx']);
      this.items = this.items.filter((_, i) => i !== idx);
    }
  }

  guardar(): void {
    this.error = '';
    this.mensaje = '';
    if (!this.proveedorNombre.trim() || this.items.length === 0) {
      this.error = 'Ingrese el proveedor y al menos un ítem.';
      return;
    }

    const payload = {
      proveedor: { nombre: this.proveedorNombre.trim() },
      ingreso: {
        almacen: this.almacen,
        fechaIngreso: this.fechaIngreso,
        tipoIngreso: this.tipoIngreso,
        numeroRemision: this.numeroRemision || null,
        numeroFactura: this.numeroFactura || null,
        numeroOrdenCompra: this.numeroOrdenCompra || null,
        recibidoPor: this.recibidoPor || 'Encargado de Almacén',
        observacion: this.observacion || null,
      },
      items: this.items.map((it) => ({
        id: it.id,
        productoId: it.productoId,
        codigoLote: it.codigoLote,
        fechaVencimiento: it.fechaVencimiento || null,
        cantidad: it.cantidad,
        precioUnitario: it.precioUnitario,
      })),
    };

    this.guardando = true;
    const obs$ = this.editandoId
      ? this.almService.actualizarIngreso(this.editandoId, payload)
      : this.almService.crearIngreso(payload);

    obs$.subscribe({
      next: (res) => {
        this.mensaje = `${res.numeroNota} ${this.editandoId ? 'actualizada' : 'registrada'} correctamente.`;
        this.guardando = false;
        if (!this.editandoId) {
          this.items = [];
          this.observacion = '';
          this.actualizarCorrelativo();
        }
      },
      error: (err) => {
        this.error = err?.error?.error?.message || 'Error al guardar la nota de ingreso.';
        this.guardando = false;
      },
    });
  }
}
