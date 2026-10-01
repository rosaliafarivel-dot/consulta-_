import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  Almacen, RemisionCabecera, RemisionDetalle, TipoRemision
} from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-remisiones',
  templateUrl: './remisiones.page.html',
  styleUrls: ['./remisiones.page.scss']
})
export class RemisionesPage implements OnInit {
  cargando = true;
  vista: 'listado' | 'nuevo' | 'detalle' = 'listado';

  almacenes: Almacen[] = [];
  cabeceras: RemisionCabecera[] = [];
  detalles: RemisionDetalle[] = [];
  medicamentos: { mdm_id: number; mdm_nombre_comercial: string }[] = [];

  filtroAlmacen: number | 'todos' = 'todos';
  filtroTipo: TipoRemision | 'todos' = 'todos';
  filtroEstado: RemisionCabecera['rmc_estado'] | 'todos' = 'todos';

  documentoSeleccionado: RemisionCabecera | null = null;

  readonly tiposRemision: { valor: TipoRemision; label: string }[] = [
    { valor: 'dispensacion', label: 'Dispensación' },
    { valor: 'devolucion',   label: 'Devolución' },
    { valor: 'merma',        label: 'Merma' },
    { valor: 'dano',         label: 'Daño' },
    { valor: 'vencimiento',  label: 'Vencimiento' },
    { valor: 'ajuste',       label: 'Ajuste' }
  ];

  // Formulario cabecera (nuevo)
  formCab = {
    rmc_almacen_id:    null as number | null,
    rmc_tipo:          null as TipoRemision | null,
    rmc_fecha:         new Date().toISOString().split('T')[0],
    rmc_destino:       '',
    rmc_farmacia_destino_id: null as number | null,
    rmc_observaciones: ''
  };

  /** Almacenes de tipo 'dispensación' son los que reponen inventario real de farmacia al confirmarse una remisión. */
  get farmacias(): Almacen[] {
    return this.almacenes.filter(a => a.alm_tipo === 'dispensacion');
  }

  // Formulario línea
  formLinea = {
    rmd_medicamento_id: null as number | null,
    rmd_cantidad:       null as number | null,
    rmd_lote:           ''
  };

  lineasTemp: RemisionDetalle[] = [];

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
      this.almacenService.listarRemisionesCabecera(),
      this.almacenService.listarRemisionesDetalle()
    ]).subscribe(([cabeceras, detalles]) => {
      this.cabeceras = cabeceras;
      this.detalles = detalles;
      if (this.documentoSeleccionado) {
        this.documentoSeleccionado = cabeceras.find(c => c.rmc_id === this.documentoSeleccionado!.rmc_id) ?? null;
      }
      this.cargando = false;
    });
  }

  // ── Listado ────────────────────────────────────────────────────
  get filasListado(): (RemisionCabecera & { _almacen: string; _tipo: string; _items: number; _unidades: number })[] {
    return this.cabeceras
      .filter(c => this.filtroAlmacen === 'todos' || c.rmc_almacen_id === this.filtroAlmacen)
      .filter(c => this.filtroTipo    === 'todos' || c.rmc_tipo        === this.filtroTipo)
      .filter(c => this.filtroEstado  === 'todos' || c.rmc_estado      === this.filtroEstado)
      .map(c => {
        const lineas = this.detalles.filter(d => d.rmd_cabecera_id === c.rmc_id);
        return {
          ...c,
          _almacen:  this.almacenes.find(a => a.alm_id === c.rmc_almacen_id)?.alm_nombre ?? '—',
          _tipo:     this.tiposRemision.find(t => t.valor === c.rmc_tipo)?.label ?? c.rmc_tipo,
          _items:    lineas.length,
          _unidades: lineas.reduce((s, d) => s + d.rmd_cantidad, 0)
        };
      });
  }

  abrirDetalle(cab: RemisionCabecera): void {
    this.documentoSeleccionado = cab;
    this.resetFormLinea();
    this.vista = 'detalle';
  }

  // ── Nuevo documento ────────────────────────────────────────────
  abrirNuevo(): void {
    this.formCab = {
      rmc_almacen_id: null, rmc_tipo: null,
      rmc_fecha: new Date().toISOString().split('T')[0],
      rmc_destino: '', rmc_farmacia_destino_id: null, rmc_observaciones: ''
    };
    this.lineasTemp = [];
    this.resetFormLinea();
    this.vista = 'nuevo';
  }

  agregarLineaTemp(): void {
    if (!this.formLinea.rmd_medicamento_id || !this.formLinea.rmd_cantidad || this.formLinea.rmd_cantidad <= 0) {
      this.toastService.advertencia('Selecciona medicamento y cantidad válida');
      return;
    }
    this.lineasTemp = [...this.lineasTemp, {
      rmd_id:            Date.now(),
      rmd_cabecera_id:   0,
      rmd_medicamento_id: this.formLinea.rmd_medicamento_id!,
      rmd_cantidad:       this.formLinea.rmd_cantidad!,
      rmd_lote:           this.formLinea.rmd_lote
    }];
    this.resetFormLinea();
  }

  eliminarLineaTemp(id: number): void {
    this.lineasTemp = this.lineasTemp.filter(l => l.rmd_id !== id);
  }

  guardarNuevo(): void {
    if (!this.formCab.rmc_almacen_id || !this.formCab.rmc_tipo) {
      this.toastService.advertencia('Selecciona almacén y tipo de remisión');
      return;
    }
    if (this.lineasTemp.length === 0) {
      this.toastService.advertencia('Agrega al menos una línea de detalle');
      return;
    }
    this.almacenService.crearRemision({
      rmc_almacen_id: this.formCab.rmc_almacen_id!,
      rmc_tipo: this.formCab.rmc_tipo!,
      rmc_fecha: this.formCab.rmc_fecha,
      rmc_destino: this.formCab.rmc_destino,
      rmc_farmacia_destino_id: this.formCab.rmc_farmacia_destino_id,
      rmc_observaciones: this.formCab.rmc_observaciones,
      items: this.lineasTemp.map(l => ({
        rmd_medicamento_id: l.rmd_medicamento_id,
        rmd_cantidad: l.rmd_cantidad,
        rmd_lote: l.rmd_lote
      }))
    }).subscribe({
      next: nueva => {
        this.toastService.exito(`Remisión ${nueva.rmc_codigo} creada como Pendiente`);
        this.recargarDocumentos();
        this.volver();
      },
      error: () => this.toastService.error('No se pudo crear la remisión')
    });
  }

  // ── Detalle documento existente ────────────────────────────────
  get lineasDelDocumento(): RemisionDetalle[] {
    return this.documentoSeleccionado
      ? this.detalles.filter(d => d.rmd_cabecera_id === this.documentoSeleccionado!.rmc_id)
      : [];
  }

  get totalUnidadesDocumento(): number {
    return this.lineasDelDocumento.reduce((s, d) => s + d.rmd_cantidad, 0);
  }

  agregarLineaDetalle(): void {
    if (!this.formLinea.rmd_medicamento_id || !this.formLinea.rmd_cantidad || this.formLinea.rmd_cantidad <= 0) {
      this.toastService.advertencia('Selecciona medicamento y cantidad válida');
      return;
    }
    this.almacenService.agregarDetalleRemision(this.documentoSeleccionado!.rmc_id, {
      rmd_medicamento_id: this.formLinea.rmd_medicamento_id!,
      rmd_cantidad: this.formLinea.rmd_cantidad!,
      rmd_lote: this.formLinea.rmd_lote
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
    this.almacenService.eliminarDetalleRemision(id).subscribe({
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
    this.cambiarEstado('confirmada', () => this.toastService.exito(`Remisión ${this.documentoSeleccionado?.rmc_codigo} confirmada`));
  }

  anular(): void {
    this.cambiarEstado('anulada', () => this.toastService.advertencia(`Remisión ${this.documentoSeleccionado?.rmc_codigo} anulada`));
  }

  private cambiarEstado(estado: RemisionCabecera['rmc_estado'], alExito: () => void): void {
    if (!this.documentoSeleccionado) return;
    this.almacenService.actualizarEstadoRemision(this.documentoSeleccionado.rmc_id, estado).subscribe({
      next: actualizado => {
        this.documentoSeleccionado = actualizado;
        this.cabeceras = this.cabeceras.map(c => c.rmc_id === actualizado.rmc_id ? actualizado : c);
        alExito();
      },
      error: () => this.toastService.error('No se pudo actualizar el estado de la remisión')
    });
  }

  // ── Helpers ────────────────────────────────────────────────────
  nombreMedicamento(id: number): string {
    return this.medicamentos.find(m => m.mdm_id === id)?.mdm_nombre_comercial ?? '—';
  }

  labelTipo(valor: string): string {
    return this.tiposRemision.find(t => t.valor === valor)?.label ?? valor;
  }

  labelAlmacen(id: number): string {
    return this.almacenes.find(a => a.alm_id === id)?.alm_nombre ?? '—';
  }

  private resetFormLinea(): void {
    this.formLinea = { rmd_medicamento_id: null, rmd_cantidad: null, rmd_lote: '' };
  }

  volver(): void {
    this.documentoSeleccionado = null;
    this.lineasTemp = [];
    this.resetFormLinea();
    this.vista = 'listado';
  }
}
