import { Component, OnInit } from '@angular/core';
import { UtiService, EquipoUti, CamaUti } from '../../../core/services/uti.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-equip-uti', templateUrl: './equipamiento.page.html', styleUrls: ['./equipamiento.page.scss'] })
export class EquipamientoUtiPage implements OnInit {
  equipos: EquipoUti[] = [];
  filtrados: EquipoUti[] = [];
  camas: CamaUti[] = [];
  cargando = true;
  terminoBusqueda = '';

  vista: 'listado' | 'detalle' | 'editar' | 'nuevo' = 'listado';
  seleccionado: EquipoUti | null = null;
  guardado = false;
  guardadoEditar = false;
  confirmandoEliminar = false;
  guardando = false;

  readonly tipos = ['Ventilación', 'Monitoreo', 'Infusión', 'Emergencia', 'Neonatal', 'Diagnóstico', 'Otro'];
  readonly estadosOp: EquipoUti['estado'][] = ['operativo', 'en_uso', 'mantenimiento', 'fuera_servicio'];

  form = { nombre: '', tipo: 'Monitoreo', marca: '', cama: '' as string | null, estado: 'operativo' as EquipoUti['estado'], cantidad: 1, numeroSerie: '' };
  formEditar = { nombre: '', tipo: '', marca: '', cama: '' as string | null, estado: 'operativo' as EquipoUti['estado'], cantidad: 1, numeroSerie: '' };

  constructor(private utiService: UtiService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
    this.utiService.listarCamas().subscribe(c => this.camas = c.filter(x => !x.eliminado));
  }

  private cargar(): void {
    this.utiService.listarEquipos().subscribe(equipos => {
      this.equipos = equipos;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  aplicarFiltros(): void {
    let lista = this.equipos.filter(e => !e.eliminado);
    const t = this.terminoBusqueda.toLowerCase();
    if (t.length >= 4) lista = lista.filter(e =>
      e.nombre.toLowerCase().includes(t) ||
      e.tipo.toLowerCase().includes(t) ||
      e.marca.toLowerCase().includes(t)
    );
    this.filtrados = lista;
  }

  filtrar(ev: Event): void {
    this.terminoBusqueda = (ev.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltros();
  }

  verDetalle(e: EquipoUti): void {
    this.seleccionado = e;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
    this.vista = 'detalle';
  }

  abrirEditar(): void {
    if (!this.seleccionado) return;
    const e = this.seleccionado;
    this.formEditar = { nombre: e.nombre, tipo: e.tipo, marca: e.marca, cama: e.cama, estado: e.estado, cantidad: e.cantidad, numeroSerie: e.numeroSerie };
    this.guardadoEditar = false;
    this.vista = 'editar';
  }

  guardarEditar(): void {
    if (!this.seleccionado) return;
    this.guardando = true;
    this.utiService.actualizarEquipo(this.seleccionado.id, {
      nombre: this.formEditar.nombre,
      tipo: this.formEditar.tipo,
      marca: this.formEditar.marca,
      cama: this.formEditar.cama || null,
      estado: this.formEditar.estado,
      cantidad: this.formEditar.cantidad,
      numeroSerie: this.formEditar.numeroSerie,
    }).subscribe({
      next: actualizado => {
        this.guardando = false;
        this.seleccionado = actualizado;
        this.guardadoEditar = true;
        this.cargar();
        this.vista = 'detalle';
        this.toastService.exito('Equipo actualizado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el equipo');
      }
    });
  }

  cancelarEditar(): void { this.vista = 'detalle'; }

  abrirNuevo(): void {
    this.form = { nombre: '', tipo: 'Monitoreo', marca: '', cama: null, estado: 'operativo', cantidad: 1, numeroSerie: '' };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardarNuevo(): void {
    this.guardando = true;
    this.utiService.crearEquipo({
      nombre: this.form.nombre,
      tipo: this.form.tipo,
      marca: this.form.marca,
      cama: this.form.cama || null,
      estado: this.form.estado,
      cantidad: this.form.cantidad,
      numeroSerie: this.form.numeroSerie,
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Equipo registrado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el equipo');
      }
    });
  }

  softDelete(): void {
    if (!this.seleccionado) return;
    this.utiService.eliminarEquipo(this.seleccionado.id).subscribe({
      next: () => {
        this.confirmandoEliminar = false;
        this.cargar();
        this.toastService.exito('Equipo eliminado correctamente');
        this.volver();
      },
      error: err => {
        this.confirmandoEliminar = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar el equipo');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.guardado = false;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
  }

  formValido(): boolean { return !!(this.form.nombre.trim() && this.form.marca.trim() && this.form.numeroSerie.trim() && this.form.cantidad >= 1); }
  formEditarValido(): boolean { return !!(this.formEditar.nombre.trim() && this.formEditar.marca.trim() && this.formEditar.numeroSerie.trim() && this.formEditar.cantidad >= 1); }

  enUso(): number { return this.filtrados.filter(e => e.estado === 'en_uso').length; }
  operativos(): number { return this.filtrados.filter(e => e.estado === 'operativo').length; }

  colorEstado(e: string): string { return ({ operativo: 'success', en_uso: 'primary', mantenimiento: 'warning', fuera_servicio: 'danger' } as any)[e] ?? 'medium'; }
  etiquetaEstado(e: string): string { return ({ operativo: 'Operativo', en_uso: 'En uso', mantenimiento: 'Mantenimiento', fuera_servicio: 'Fuera de servicio' } as any)[e] ?? e; }

  numeroCamas(): string[] { return this.camas.filter(c => !c.eliminado).map(c => c.numero); }
}
