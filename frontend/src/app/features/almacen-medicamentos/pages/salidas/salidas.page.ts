import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AccionTabla, ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import {
  AlmMedLoteItem,
  AlmMedProducto,
  AlmMedSolicitante,
  AlmMedUnidadDestino,
} from '../../../../core/models/almacen-medicamentos.model';

interface ItemSalidaBorrador {
  loteId: number;
  productoNombre: string;
  codigoLote: string;
  disponible: number;
  cantidad: number;
}

@Component({
  standalone: false,
  selector: 'app-alm-med-salidas',
  templateUrl: './salidas.page.html',
  styleUrls: ['./salidas.page.scss'],
})
export class SalidasPage implements OnInit {
  editandoId: number | null = null;
  numeroSalida = 1;
  fechaSalida = new Date().toISOString().slice(0, 10);
  almacenOrigen = 'REGIONAL LA PAZ';
  unidadDestinoId: number | null = null;
  numeroPedido = '';
  solicitadoPor = '';
  entregadoA = '';
  observaciones = '';

  unidades: AlmMedUnidadDestino[] = [];
  solicitantes: AlmMedSolicitante[] = [];
  productos: AlmMedProducto[] = [];
  lotesDisponibles: AlmMedLoteItem[] = [];

  productoSeleccionadoId: number | null = null;
  loteSeleccionadoId: number | null = null;
  cantidadDespacho = 1;

  detalle: ItemSalidaBorrador[] = [];
  guardando = false;
  mensaje = '';
  error = '';

  columnasDetalle: ColumnaTabla[] = [
    { clave: 'productoNombre', titulo: 'Producto' },
    { clave: 'codigoLote', titulo: 'Lote FEFO' },
    { clave: 'cantidad', titulo: 'Cantidad', alineacion: 'end', numerico: true },
  ];

  accionesDetalle: AccionTabla[] = [
    { id: 'eliminar', icono: 'trash-outline', titulo: 'Quitar ítem', tono: 'danger' },
  ];

  constructor(
    private almService: AlmacenMedicamentosService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.almService.listarUnidadesDestino().subscribe((u) => (this.unidades = u));
    this.almService.listarSolicitantes().subscribe((s) => (this.solicitantes = s));
    this.almService.listarProductos().subscribe((p) => (this.productos = p));

    const editar = Number(this.route.snapshot.queryParamMap.get('editar') || 0);
    if (editar > 0) {
      this.cargarParaEdicion(editar);
    } else {
      this.actualizarCorrelativo();
    }
  }

  get filasDetalle(): Record<string, any>[] {
    return this.detalle.map((d, idx) => ({ ...d, _idx: idx }));
  }

  actualizarCorrelativo(): void {
    if (this.editandoId) return;
    this.almService.siguienteNumeroSalida(this.fechaSalida).subscribe((res) => {
      this.numeroSalida = res.numeroSalida;
    });
  }

  cargarLotesProducto(): void {
    this.loteSeleccionadoId = null;
    this.lotesDisponibles = [];
    if (!this.productoSeleccionadoId) return;
    this.almService.listarLotesPorProducto(Number(this.productoSeleccionadoId)).subscribe((lotes) => {
      this.lotesDisponibles = lotes;
      if (lotes.length > 0) this.loteSeleccionadoId = lotes[0].id;
    });
  }

  cargarParaEdicion(id: number): void {
    this.almService.obtenerSalida(id).subscribe({
      next: (sal) => {
        this.editandoId = sal.id;
        this.numeroSalida = sal.numeroSalida;
        this.fechaSalida = sal.fechaSalida;
        this.almacenOrigen = sal.almacenOrigen;
        this.unidadDestinoId = sal.unidadDestinoId;
        this.numeroPedido = sal.numeroPedido || '';
        this.solicitadoPor = sal.solicitadoPor || '';
        this.entregadoA = sal.entregadoA || '';
        this.observaciones = sal.observaciones || '';
        this.detalle = (sal.detalles || []).map((d: any) => ({
          loteId: d.loteId,
          productoNombre: `${d.lote?.producto?.codigo || ''} - ${d.lote?.producto?.nombre || ''}`.trim(),
          codigoLote: d.lote?.codigoLote || 'S/L',
          disponible: Number(d.lote?.cantidadActual || 0) + Number(d.cantidad),
          cantidad: Number(d.cantidad),
        }));
      },
      error: (err) => (this.error = err?.error?.error?.message || 'No se pudo cargar la salida'),
    });
  }

  agregarDetalle(): void {
    this.error = '';
    const prod = this.productos.find((p) => p.id === Number(this.productoSeleccionadoId));
    const lote = this.lotesDisponibles.find((l) => l.id === Number(this.loteSeleccionadoId));
    if (!prod || !lote) {
      this.error = 'Seleccione producto y lote disponible.';
      return;
    }
    if (this.cantidadDespacho <= 0 || this.cantidadDespacho > lote.cantidadActual) {
      this.error = `Cantidad inválida. Stock disponible en lote: ${lote.cantidadActual}.`;
      return;
    }

    this.detalle = [
      ...this.detalle,
      {
        loteId: lote.id,
        productoNombre: `${prod.codigo} - ${prod.nombre}`,
        codigoLote: lote.codigoLote,
        disponible: lote.cantidadActual,
        cantidad: Number(this.cantidadDespacho),
      },
    ];
    this.cantidadDespacho = 1;
  }

  onAccionDetalle(ev: { accion: string; fila: Record<string, any> }): void {
    if (ev.accion === 'eliminar') {
      const idx = Number(ev.fila['_idx']);
      this.detalle = this.detalle.filter((_, i) => i !== idx);
    }
  }

  guardar(): void {
    this.error = '';
    this.mensaje = '';
    if (!this.unidadDestinoId || !this.solicitadoPor.trim() || this.detalle.length === 0) {
      this.error = 'Complete unidad destino, solicitante y al menos un lote a despachar.';
      return;
    }

    const payload = {
      fechaSalida: this.fechaSalida,
      almacenOrigen: this.almacenOrigen,
      unidadDestinoId: this.unidadDestinoId,
      numeroPedido: this.numeroPedido || null,
      solicitadoPor: this.solicitadoPor.trim(),
      entregadoA: this.entregadoA || null,
      observaciones: this.observaciones || null,
      detalle: this.detalle.map((d) => ({ loteId: d.loteId, cantidad: d.cantidad })),
    };

    this.guardando = true;
    const obs$ = this.editandoId
      ? this.almService.actualizarSalida(this.editandoId, payload)
      : this.almService.crearSalida(payload);

    obs$.subscribe({
      next: (res) => {
        this.mensaje = `Nota de salida N.º ${res.numeroSalida} ${this.editandoId ? 'actualizada' : 'registrada'} correctamente.`;
        this.guardando = false;
        if (!this.editandoId) {
          this.detalle = [];
          this.observaciones = '';
          this.actualizarCorrelativo();
        }
      },
      error: (err) => {
        this.error = err?.error?.error?.message || 'Error al guardar la salida.';
        this.guardando = false;
      },
    });
  }
}
