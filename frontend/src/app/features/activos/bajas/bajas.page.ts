import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoFijo } from '../../../core/models/activo.model';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { formatearFecha, mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-bajas-activos',
  templateUrl: './bajas.page.html',
  styleUrls: ['./bajas.page.scss']
})
export class BajasActivosPage implements OnInit {
  q = '';
  pagina = 1;
  total = 0;
  items: ActivoFijo[] = [];
  cargando = true;
  columnas: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'nombre', titulo: 'Activo' },
    { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'fechaBaja', titulo: 'Fecha de baja' },
    { clave: 'motivo', titulo: 'Motivo' }
  ];

  readonly acciones: AccionTabla[] = [
    { id: 'acta', icono: 'document-text-outline', titulo: 'Acta de baja (PDF)', tono: 'primary' },
    { id: 'qr', icono: 'qr-code-outline', titulo: 'Sacar código QR', tono: 'medium' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService) {}

  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const activo = this.items.find(a => a.id === ev.fila['id']);
    if (!activo) return;
    if (ev.accion === 'qr') this.pdf.etiquetaQr(activo);
    else this.pdf.actaBaja(activo);
  }

  actaBaja(fila: Record<string, any>): void {
    const activo = this.items.find(a => a.id === fila['id']);
    if (activo) this.pdf.actaBaja(activo);
  }

  get filas() {
    return this.items.map(a => ({
      id: a.id, codigo: a.codigo, nombre: a.nombre, categoria: a.categoria ?? '—',
      fechaBaja: formatearFecha(a.fechaBaja), motivo: a.motivoBaja ?? '—'
    }));
  }

  readonly porPagina = 50;

  alBuscarTexto(texto: string): void { this.q = texto; this.buscar(1); }

  ngOnInit(): void { this.buscar(); }

  buscar(pagina = 1): void {
    this.pagina = pagina;
    this.cargando = true;
    this.activos.listar({ estado: 'BAJA', q: this.q, pagina, porPagina: this.porPagina }).subscribe({
      next: r => { this.items = r.items; this.total = r.total; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }
}
