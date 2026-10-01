import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  Almacen, IngresoCabecera, IngresoDetalle, TipoIngreso
} from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-ingresos',
  templateUrl: './ingresos.page.html',
  styleUrls: ['./ingresos.page.scss']
})
export class IngresosPage implements OnInit {
  cargando = true;
  vista: 'listado' | 'nuevo' | 'detalle' = 'listado';

  almacenes: Almacen[] = [];
  cabeceras: IngresoCabecera[] = [];
  detalles: IngresoDetalle[] = [];
  medicamentos: { mdm_id: number; mdm_nombre_comercial: string }[] = [];

  filtroAlmacen: number | 'todos' = 'todos';
  filtroTipo: TipoIngreso | 'todos' = 'todos';
  filtroEstado: IngresoCabecera['igc_estado'] | 'todos' = 'todos';

  documentoSeleccionado: IngresoCabecera | null = null;

  readonly tiposIngreso: { valor: TipoIngreso; label: string }[] = [
    { valor: 'compra',     label: 'Compra' },
    { valor: 'traspaso',   label: 'Traspaso' },
    { valor: 'devolucion', label: 'Devolución' },
    { valor: 'ajuste',     label: 'Ajuste' }
  ];

  // Formulario cabecera (nuevo)
  formCab = {
    igc_almacen_id:   null as number | null,
    igc_tipo:         null as TipoIngreso | null,
    igc_fecha:        new Date().toISOString().split('T')[0],
    igc_proveedor:    '',
    igc_observaciones: ''
  };

  // Formulario línea (nuevo / detalle editable)
  formLinea = {
    igd_medicamento_id:   null as number | null,
    igd_cantidad:         null as number | null,
    igd_lote:             '',
    igd_fecha_vencimiento: '',
    igd_costo_unitario:   null as number | null,
    igd_ubicacion_rack:   ''
  };

  // Líneas temporales mientras se crea el documento
  lineasTemp: IngresoDetalle[] = [];

  constructor(
    private almacenService: AlmacenService,
    private clinicoService: ClinicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.almacenService.listarAlmacenes(),
      this.clinicoService.listarMedicamentos()
    ]).subscribe(([almacenes, meds]) => {
      this.almacenes = almacenes;
      this.medicamentos = meds.map(m => ({ mdm_id: m.mdm_id, mdm_nombre_comercial: m.mdm_nombre_comercial }));
      this.recargarDocumentos();
    });
  }

  private recargarDocumentos(): void {
    combineLatest([
      this.almacenService.listarIngresosCabecera(),
      this.almacenService.listarIngresosDetalle()
    ]).subscribe(([cabeceras, detalles]) => {
      this.cabeceras = cabeceras;
      this.detalles = detalles;
      if (this.documentoSeleccionado) {
        this.documentoSeleccionado = cabeceras.find(c => c.igc_id === this.documentoSeleccionado!.igc_id) ?? null;
      }
      this.cargando = false;
    });
  }

  // ── Listado ────────────────────────────────────────────────────
  get filasListado(): (IngresoCabecera & { _almacen: string; _tipo: string; _items: number; _unidades: number })[] {
    return this.cabeceras
      .filter(c => this.filtroAlmacen === 'todos' || c.igc_almacen_id === this.filtroAlmacen)
      .filter(c => this.filtroTipo    === 'todos' || c.igc_tipo        === this.filtroTipo)
      .filter(c => this.filtroEstado  === 'todos' || c.igc_estado      === this.filtroEstado)
      .map(c => {
        const lineas = this.detalles.filter(d => d.igd_cabecera_id === c.igc_id);
        return {
          ...c,
          _almacen:   this.almacenes.find(a => a.alm_id === c.igc_almacen_id)?.alm_nombre ?? '—',
          _tipo:      this.tiposIngreso.find(t => t.valor === c.igc_tipo)?.label ?? c.igc_tipo,
          _items:     lineas.length,
          _unidades:  lineas.reduce((s, d) => s + d.igd_cantidad, 0)
        };
      });
  }

  abrirDetalle(cab: IngresoCabecera): void {
    this.documentoSeleccionado = cab;
    this.resetFormLinea();
    this.vista = 'detalle';
  }

  // ── Nuevo documento ────────────────────────────────────────────
  abrirNuevo(): void {
    this.formCab = {
      igc_almacen_id: null, igc_tipo: null,
      igc_fecha: new Date().toISOString().split('T')[0],
      igc_proveedor: '', igc_observaciones: ''
    };
    this.lineasTemp = [];
    this.resetFormLinea();
    this.vista = 'nuevo';
  }

  agregarLineaTemp(): void {
    if (!this.formLinea.igd_medicamento_id || !this.formLinea.igd_cantidad || this.formLinea.igd_cantidad <= 0) {
      this.toastService.advertencia('Selecciona medicamento y cantidad válida');
      return;
    }
    this.lineasTemp = [...this.lineasTemp, {
      igd_id:               Date.now(),
      igd_cabecera_id:      0,
      igd_medicamento_id:   this.formLinea.igd_medicamento_id!,
      igd_cantidad:         this.formLinea.igd_cantidad!,
      igd_lote:             this.formLinea.igd_lote,
      igd_fecha_vencimiento: this.formLinea.igd_fecha_vencimiento,
      igd_costo_unitario:   this.formLinea.igd_costo_unitario ?? 0,
      igd_ubicacion_rack:   this.formLinea.igd_ubicacion_rack
    }];
    this.resetFormLinea();
  }

  eliminarLineaTemp(id: number): void {
    this.lineasTemp = this.lineasTemp.filter(l => l.igd_id !== id);
  }

  guardarNuevo(): void {
    if (!this.formCab.igc_almacen_id || !this.formCab.igc_tipo) {
      this.toastService.advertencia('Selecciona almacén y tipo de ingreso');
      return;
    }
    if (this.lineasTemp.length === 0) {
      this.toastService.advertencia('Agrega al menos una línea de detalle');
      return;
    }
    this.almacenService.crearIngreso({
      igc_almacen_id: this.formCab.igc_almacen_id!,
      igc_tipo: this.formCab.igc_tipo!,
      igc_fecha: this.formCab.igc_fecha,
      igc_proveedor: this.formCab.igc_proveedor,
      igc_observaciones: this.formCab.igc_observaciones,
      items: this.lineasTemp.map(l => ({
        igd_medicamento_id: l.igd_medicamento_id,
        igd_cantidad: l.igd_cantidad,
        igd_lote: l.igd_lote,
        igd_fecha_vencimiento: l.igd_fecha_vencimiento,
        igd_costo_unitario: l.igd_costo_unitario ?? 0,
        igd_ubicacion_rack: l.igd_ubicacion_rack ?? ''
      }))
    }).subscribe({
      next: nueva => {
        this.toastService.exito(`Ingreso ${nueva.igc_codigo} creado como Pendiente`);
        this.recargarDocumentos();
        this.volver();
      },
      error: () => this.toastService.error('No se pudo crear el ingreso')
    });
  }

  // ── Detalle de documento existente ────────────────────────────
  get lineasDelDocumento(): IngresoDetalle[] {
    return this.documentoSeleccionado
      ? this.detalles.filter(d => d.igd_cabecera_id === this.documentoSeleccionado!.igc_id)
      : [];
  }

  get totalUnidadesDocumento(): number {
    return this.lineasDelDocumento.reduce((s, d) => s + d.igd_cantidad, 0);
  }

  agregarLineaDetalle(): void {
    if (!this.formLinea.igd_medicamento_id || !this.formLinea.igd_cantidad || this.formLinea.igd_cantidad <= 0) {
      this.toastService.advertencia('Selecciona medicamento y cantidad válida');
      return;
    }
    this.almacenService.agregarDetalleIngreso(this.documentoSeleccionado!.igc_id, {
      igd_medicamento_id: this.formLinea.igd_medicamento_id!,
      igd_cantidad: this.formLinea.igd_cantidad!,
      igd_lote: this.formLinea.igd_lote,
      igd_fecha_vencimiento: this.formLinea.igd_fecha_vencimiento,
      igd_costo_unitario: this.formLinea.igd_costo_unitario ?? 0,
      igd_ubicacion_rack: this.formLinea.igd_ubicacion_rack
    }).subscribe({
      next: () => {
        this.resetFormLinea();
        this.recargarDocumentos();
        this.toastService.exito('Línea agregada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo agregar la línea')
    });
  }

  eliminarLineaDetalle(id: number): void {
    this.almacenService.eliminarDetalleIngreso(id).subscribe({
      next: () => {
        this.recargarDocumentos();
        this.toastService.exito('Línea eliminada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar la línea')
    });
  }

  confirmar(): void {
    if (this.lineasDelDocumento.length === 0) {
      this.toastService.advertencia('El documento no tiene líneas de detalle');
      return;
    }
    this.cambiarEstado('confirmado', () => this.toastService.exito(`Ingreso ${this.documentoSeleccionado?.igc_codigo} confirmado`));
  }

  anular(): void {
    this.cambiarEstado('anulado', () => this.toastService.advertencia(`Ingreso ${this.documentoSeleccionado?.igc_codigo} anulado`));
  }

  private cambiarEstado(estado: IngresoCabecera['igc_estado'], alExito: () => void): void {
    if (!this.documentoSeleccionado) return;
    this.almacenService.actualizarEstadoIngreso(this.documentoSeleccionado.igc_id, estado).subscribe({
      next: actualizado => {
        this.documentoSeleccionado = actualizado;
        this.cabeceras = this.cabeceras.map(c => c.igc_id === actualizado.igc_id ? actualizado : c);
        alExito();
      },
      error: () => this.toastService.error('No se pudo actualizar el estado del ingreso')
    });
  }

  // ── Helpers ────────────────────────────────────────────────────
  nombreMedicamento(id: number): string {
    return this.medicamentos.find(m => m.mdm_id === id)?.mdm_nombre_comercial ?? '—';
  }

  labelTipo(valor: string): string {
    return this.tiposIngreso.find(t => t.valor === valor)?.label ?? valor;
  }

  labelAlmacen(id: number): string {
    return this.almacenes.find(a => a.alm_id === id)?.alm_nombre ?? '—';
  }

  private resetFormLinea(): void {
    this.formLinea = { igd_medicamento_id: null, igd_cantidad: null, igd_lote: '', igd_fecha_vencimiento: '', igd_costo_unitario: null, igd_ubicacion_rack: '' };
  }

  volver(): void {
    this.documentoSeleccionado = null;
    this.lineasTemp = [];
    this.resetFormLinea();
    this.vista = 'listado';
  }
}
