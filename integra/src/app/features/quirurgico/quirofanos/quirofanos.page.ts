import { Component, OnInit } from '@angular/core';
import { Quirofano } from '../../../core/models/quirurgico.model';
import { QuirurgicoService } from '../../../core/services/quirurgico.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-quirofanos', templateUrl: './quirofanos.page.html', styleUrls: ['./quirofanos.page.scss'] })
export class QuirofanosPage implements OnInit {
  quirofanos: Quirofano[] = [];
  filtrados: Quirofano[] = [];
  cargando = true;
  terminoBusqueda = '';

  vista: 'listado' | 'detalle' | 'editar' | 'nuevo' = 'listado';
  subvista: 'mapa' | 'lista' = 'mapa';
  seleccionado: Quirofano | null = null;
  guardado = false;
  guardadoEditar = false;
  confirmandoEliminar = false;
  procesando = false;

  readonly tipos = ['Cirugía General', 'Traumatología', 'Emergencias', 'Ginecología', 'Cardiología', 'Neurocirugía', 'Urología', 'Oftalmología', 'Otro'];
  readonly estadosOp: Quirofano['qrf_estado'][] = ['disponible', 'en_uso', 'mantenimiento'];

  form = { qrf_nombre: '', qrf_tipo_cirugia: 'Cirugía General', qrf_estado: 'disponible' as Quirofano['qrf_estado'], qrf_activo: true };
  formEditar = { qrf_nombre: '', qrf_tipo_cirugia: '', qrf_estado: 'disponible' as Quirofano['qrf_estado'], qrf_activo: true };

  constructor(private qService: QuirurgicoService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.qService.listarQuirofanos().subscribe(l => {
      this.quirofanos = l;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  aplicarFiltros(): void {
    let lista = this.quirofanos.filter(q => !q.eliminado);
    const t = this.terminoBusqueda.toLowerCase();
    if (t.length >= 4) lista = lista.filter(q => q.qrf_nombre.toLowerCase().includes(t) || q.qrf_tipo_cirugia.toLowerCase().includes(t));
    this.filtrados = lista;
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltros();
  }

  verDetalle(q: Quirofano): void {
    this.seleccionado = q;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
    this.vista = 'detalle';
  }

  abrirEditar(): void {
    if (!this.seleccionado) return;
    const q = this.seleccionado;
    this.formEditar = { qrf_nombre: q.qrf_nombre, qrf_tipo_cirugia: q.qrf_tipo_cirugia, qrf_estado: q.qrf_estado, qrf_activo: q.qrf_activo };
    this.guardadoEditar = false;
    this.vista = 'editar';
  }

  guardarEditar(): void {
    if (!this.seleccionado) return;
    this.procesando = true;
    this.qService.actualizarQuirofano(this.seleccionado.qrf_id, {
      nombre: this.formEditar.qrf_nombre,
      tipoCirugia: this.formEditar.qrf_tipo_cirugia,
      estado: this.formEditar.qrf_estado,
      activo: this.formEditar.qrf_activo
    }).subscribe({
      next: actualizado => {
        this.procesando = false;
        this.seleccionado = actualizado;
        this.guardadoEditar = true;
        this.cargar();
        this.vista = 'detalle';
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el quirófano');
      }
    });
  }

  cancelarEditar(): void { this.vista = 'detalle'; }

  abrirNuevo(): void {
    this.form = { qrf_nombre: '', qrf_tipo_cirugia: 'Cirugía General', qrf_estado: 'disponible', qrf_activo: true };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardarNuevo(): void {
    this.procesando = true;
    this.qService.crearQuirofano({
      nombre: this.form.qrf_nombre,
      tipoCirugia: this.form.qrf_tipo_cirugia,
      estado: this.form.qrf_estado,
      activo: this.form.qrf_activo
    }).subscribe({
      next: () => {
        this.procesando = false;
        this.guardado = true;
        this.cargar();
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el quirófano');
      }
    });
  }

  softDelete(): void {
    if (!this.seleccionado) return;
    this.procesando = true;
    this.qService.eliminarQuirofano(this.seleccionado.qrf_id).subscribe({
      next: () => {
        this.procesando = false;
        this.confirmandoEliminar = false;
        this.cargar();
        this.volver();
      },
      error: err => {
        this.procesando = false;
        this.confirmandoEliminar = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar el quirófano');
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

  formValido(): boolean { return !!this.form.qrf_nombre.trim(); }
  formEditarValido(): boolean { return !!this.formEditar.qrf_nombre.trim(); }

  colorEstado(e: string): string { return ({ disponible: 'success', en_uso: 'warning', mantenimiento: 'danger' } as any)[e] ?? 'medium'; }
  etiquetaEstado(e: string): string { return ({ disponible: 'Disponible', en_uso: 'En uso', mantenimiento: 'Mantenimiento' } as any)[e] ?? e; }
  disponibles(): number { return this.filtrados.filter(q => q.qrf_estado === 'disponible').length; }

  /** Agrupa los quirófanos filtrados por especialidad — es la distribución real del ala quirúrgica, para el "Mapa de quirófanos". */
  gruposEspecialidad(): { tipo: string; quirofanos: Quirofano[] }[] {
    const porTipo = new Map<string, Quirofano[]>();
    for (const q of this.filtrados) {
      if (!porTipo.has(q.qrf_tipo_cirugia)) porTipo.set(q.qrf_tipo_cirugia, []);
      porTipo.get(q.qrf_tipo_cirugia)!.push(q);
    }
    return Array.from(porTipo.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([tipo, quirofanos]) => ({ tipo, quirofanos: quirofanos.sort((a, b) => a.qrf_nombre.localeCompare(b.qrf_nombre)) }));
  }
}
