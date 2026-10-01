import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCatalogoItem, ActivoCustodio } from '../../../core/models/activo.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-custodios',
  templateUrl: './custodios.page.html',
  styleUrls: ['./custodios.page.scss']
})
export class CustodiosPage implements OnInit {
  vista: 'listado' | 'formulario' = 'listado';
  cargando = true;
  guardando = false;
  q = '';
  items: ActivoCustodio[] = [];
  areas: ActivoCatalogoItem[] = [];
  editandoId: number | null = null;
  form: Partial<ActivoCustodio> = {};

  columnas: ColumnaTabla[] = [
    { clave: 'nombreCompleto', titulo: 'Custodio' },
    { clave: 'ci', titulo: 'CI' },
    { clave: 'cargo', titulo: 'Cargo' },
    { clave: 'area', titulo: 'Área' },
    { clave: 'usuario', titulo: 'Usuario INTEGRA' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService, private pdf: PdfActivosService) {}

  /** INFORME DE ACTIVOS ASIGNADOS: todo lo que el custodio tiene a su cargo. */
  informeAsignados(): void {
    const c = this.items.find(x => x.id === this.editandoId);
    if (!c) return;
    this.activos.listar({ custodioId: c.id, porPagina: 200 }).subscribe({
      next: r => {
        const vigentes = r.items.filter(a => a.estado !== 'BAJA');
        if (!vigentes.length) { this.toast.advertencia('El custodio no tiene activos a su cargo'); return; }
        this.pdf.informeAsignados(c, vigentes.map(a => ({ ...a, fechaAsignacion: a.fechaTransferencia })));
      },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  get filas() {
    return this.items.map(c => ({
      id: c.id, nombreCompleto: c.nombreCompleto, ci: c.ci ?? '—', cargo: c.cargo,
      area: c.area ?? '—', usuario: c.usuarioId ? `#${c.usuarioId}` : '—'
    }));
  }

  ngOnInit(): void {
    this.activos.obtenerCatalogo().subscribe({ next: c => (this.areas = c.areas) });
    this.buscar();
  }

  buscar(): void {
    this.cargando = true;
    this.activos.listarCustodios({ q: this.q }).subscribe({
      next: r => { this.items = r; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  nuevo(): void { this.editandoId = null; this.form = { nombre: '', apellido: '', cargo: '', areaId: null, ci: '', usuarioId: null }; this.vista = 'formulario'; }

  editar(fila: Record<string, any>): void {
    const c = this.items.find(x => x.id === fila['id']);
    if (!c) return;
    this.editandoId = c.id;
    this.form = { ...c };
    this.vista = 'formulario';
  }

  cancelar(): void { this.vista = 'listado'; }

  guardar(): void {
    if (!this.form.nombre?.trim() || !this.form.cargo?.trim()) { this.toast.advertencia('Nombre y cargo son obligatorios'); return; }
    const datos = {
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

  async quitar(): Promise<void> {
    if (!this.editandoId) return;
    const ok = await this.confirmService.confirmar({
      titulo: 'Quitar custodio',
      mensaje: 'Si tiene historial se dejará inactivo; si tiene activos a su cargo no se podrá quitar.',
      textoConfirmar: 'Quitar', peligroso: true
    });
    if (!ok) return;
    this.activos.eliminarCustodio(this.editandoId).subscribe({
      next: r => { this.toast.exito(r.desactivado ? 'Custodio desactivado (tiene historial)' : 'Custodio eliminado'); this.vista = 'listado'; this.buscar(); },
      error: e => this.toast.error(mensajeError(e))
    });
  }
}
