import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogoItem, ActivoCustodio, ActivoFijo } from '../../../core/models/activo.model';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { formatearFecha, mensajeError, textoCalidad, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-custodios',
  templateUrl: './custodios.page.html',
  styleUrls: ['./custodios.page.scss']
})
export class CustodiosPage {
  vista: 'listado' | 'formulario' | 'bienes' = 'listado';
  seleccionado?: ActivoCustodio;
  bienes: ActivoFijo[] = [];
  filasBienes: Record<string, unknown>[] = [];
  consultaBienes?: Subscription;
  readonly fecha = formatearFecha;
  readonly columnasBienes: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' }, { clave: 'nombre', titulo: 'Activo' },
    { clave: 'zona', titulo: 'Zona' }, { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'calidad', titulo: 'Calidad' }, { clave: 'estado', titulo: 'Estado' },
    { clave: 'alta', titulo: 'Alta' }, { clave: 'asignacion', titulo: 'Asignación' },
    { clave: 'descripcion', titulo: 'Descripción' }
  ];
  cargando = true;
  guardando = false;
  incluirInactivos = false;
  items: ActivoCustodio[] = [];
  areas: ActivoCatalogoItem[] = [];
  editandoId: number | null = null;
  form: Partial<ActivoCustodio> = {};

  private readonly columnasBase: ColumnaTabla[] = [
    { clave: 'nombreCompleto', titulo: 'Custodio' },
    { clave: 'ci', titulo: 'CI' },
    { clave: 'cargo', titulo: 'Cargo' },
    { clave: 'area', titulo: 'Área' }
  ];
  private readonly columnasConUsuario: ColumnaTabla[] = [...this.columnasBase, { clave: 'usuario', titulo: 'Usuario INTEGRA' }];

  /** La columna «Usuario INTEGRA» sólo aparece si al menos un custodio tiene usuario vinculado (si no, es una columna de «—»). */
  get columnas(): ColumnaTabla[] {
    return this.items.some(c => c.usuarioId) ? this.columnasConUsuario : this.columnasBase;
  }

  readonly acciones: AccionTabla[] = [
    { id: 'bienes', icono: 'cube-outline', titulo: 'Ver activos asignados', tono: 'primary' },
    { id: 'editar', icono: 'create-outline', titulo: 'Editar', tono: 'primary' },
    { id: 'informe', icono: 'document-text-outline', titulo: 'Informe de activos asignados (PDF)', tono: 'medium' },
    { id: 'quitar', icono: 'trash-outline', titulo: 'Quitar custodio', tono: 'danger' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService,
    private pdf: PdfActivosService, private route: ActivatedRoute, private router: Router) {}

  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const c = this.items.find(x => x.id === ev.fila['id']);
    if (!c) return;
    if (ev.accion === 'bienes') this.verBienes(c.id);
    else if (ev.accion === 'editar') this.editar(ev.fila);
    else if (ev.accion === 'informe') this.informeAsignados(c);
    else if (ev.accion === 'quitar') this.quitar(c.id);
  }

  /** INFORME DE ACTIVOS ASIGNADOS: todo lo que el custodio tiene a su cargo. */
  informeAsignados(custodio?: ActivoCustodio): void {
    const c = custodio ?? this.items.find(x => x.id === this.editandoId);
    if (!c) return;
    this.activos.listarTodos({ custodioId: c.id }).subscribe({
      next: r => {
        const vigentes = r.filter(a => a.estado !== 'BAJA');
        if (!vigentes.length) { this.toast.advertencia('El custodio no tiene activos a su cargo'); return; }
        this.pdf.informeAsignados(c, vigentes.map(a => ({ ...a, fechaAsignacion: a.fechaAsignacion ?? a.fechaTransferencia })));
      },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  filas: Record<string, unknown>[] = [];

  verBienes(id: number): void {
    this.seleccionado = this.items.find(c => c.id === id);
    this.vista = 'bienes';
    this.consultaBienes?.unsubscribe();
    this.bienes = [];
    this.filasBienes = [];
    this.consultaBienes = this.activos.listarTodos({ custodioId: id }).subscribe({
      next: registros => {
        this.bienes = registros.filter(a => a.estado !== 'BAJA');
        this.filasBienes = this.bienes.map(a => ({
          ...a, estado: textoEstado(a.estado), calidad: textoCalidad(a.calidad),
          alta: formatearFecha(a.fechaAlta), asignacion: formatearFecha(a.fechaAsignacion ?? a.fechaTransferencia)
        }));
      },
      error: e => { this.cancelar(); this.toast.error(mensajeError(e)); }
    });
  }

  abrirActivo(id: number): void {
    this.router.navigate(['/activos/inventario'], { queryParams: { activoId: id } });
  }

  ionViewWillEnter(): void {
    this.activos.obtenerCatalogo().subscribe({ next: c => (this.areas = c.areas), error: e => this.toast.error(mensajeError(e)) });
    if (this.route.snapshot.queryParamMap.get('nuevo') === '1') this.nuevo();
    else if (this.vista === 'bienes' && this.seleccionado) this.verBienes(this.seleccionado.id);
    this.buscar();
  }

  buscar(): void {
    this.cargando = true;
    this.activos.listarCustodios({ incluirInactivos: this.incluirInactivos }).subscribe({
      next: r => {
        this.items = r;
        this.filas = r.map(c => ({
          id: c.id, nombreCompleto: c.nombreCompleto + (c.activo ? '' : ' · Inactivo'), ci: c.ci ?? '—',
          cargo: c.cargo, area: c.area ?? '—', usuario: c.usuarioId ? `#${c.usuarioId}` : '—'
        }));
        this.cargando = false;
      },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  nuevo(): void { this.editandoId = null; this.form = { nombre: '', apellido: '', cargo: '', areaId: null, ci: '', usuarioId: null }; this.vista = 'formulario'; }

  editar(fila: Record<string, any>): void {
    const c = this.items.find(x => x.id === fila['id']);
    if (!c) return;
    this.editandoId = c.id;
    this.form = { ...c, fechaNacimiento: c.fechaNacimiento?.slice(0, 10) };
    this.vista = 'formulario';
  }

  cancelar(): void {
    this.consultaBienes?.unsubscribe();
    this.vista = 'listado';
  }

  guardar(): void {
    if (!this.form.nombre?.trim() || !this.form.cargo?.trim()) { this.toast.advertencia('Nombre y cargo son obligatorios'); return; }
    const datos = {
      fechaNacimiento: this.form.fechaNacimiento || null,
      activo: this.form.activo,
      nombre: this.form.nombre, apellido: this.form.apellido ?? '', ci: this.form.ci || null, cargo: this.form.cargo,
      modalidad: this.form.modalidad || null, areaId: this.form.areaId ?? null,
      usuarioId: this.form.usuarioId ? Number(this.form.usuarioId) : null, observaciones: this.form.observaciones || null
    };
    this.guardando = true;
    const peticion = this.editandoId ? this.activos.actualizarCustodio(this.editandoId, datos) : this.activos.crearCustodio(datos);
    peticion.subscribe({
      next: () => { this.guardando = false; this.toast.exito('Custodio guardado'); this.vista = 'listado'; this.buscar(); },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  async quitar(id: number | null = this.editandoId): Promise<void> {
    if (!id) return;
    const ok = await this.confirmService.confirmar({
      titulo: 'Quitar custodio',
      mensaje: 'Si tiene historial se dejará inactivo; si tiene activos a su cargo no se podrá quitar.',
      textoConfirmar: 'Quitar', peligroso: true
    });
    if (!ok) return;
    this.activos.eliminarCustodio(id).subscribe({
      next: r => { this.toast.exito(r.desactivado ? 'Custodio desactivado (tiene historial)' : 'Custodio eliminado'); this.vista = 'listado'; this.buscar(); },
      error: e => this.toast.error(mensajeError(e))
    });
  }
}
