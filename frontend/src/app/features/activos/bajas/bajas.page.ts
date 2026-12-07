import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoFijo, CALIDAD_ACTIVO_UI } from '../../../core/models/activo.model';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { formatearFecha, mensajeError, textoCalidad } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-bajas-activos',
  templateUrl: './bajas.page.html',
  styleUrls: ['./bajas.page.scss']
})
export class BajasActivosPage {
  q = '';
  desde = '';
  hasta = '';
  calidad = '';
  error = '';
  readonly calidades = Object.entries(CALIDAD_ACTIVO_UI);
  private consulta?: Subscription;
  pagina = 1;
  total = 0;
  items: ActivoFijo[] = [];
  cargando = true;
  columnas: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'nombre', titulo: 'Activo' },
    { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'calidad', titulo: 'Calidad' },
    { clave: 'custodio', titulo: 'Último custodio' },
    { clave: 'fechaBaja', titulo: 'Fecha de baja' },
    { clave: 'motivo', titulo: 'Motivo' }
  ];

  readonly acciones: AccionTabla[] = [
    { id: 'ficha', icono: 'eye-outline', titulo: 'Ver ficha, fotos e historial', tono: 'primary' },
    { id: 'acta', icono: 'document-text-outline', titulo: 'Acta de baja (PDF)', tono: 'primary' },
    { id: 'qr', icono: 'qr-code-outline', titulo: 'Etiqueta QR', tono: 'medium' }
  ];

  constructor(private activos: ActivoService, private router: Router, private pdf: PdfActivosService) {}

  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const activo = this.items.find(a => a.id === ev.fila['id']);
    if (!activo) return;
    if (ev.accion === 'ficha') this.router.navigate(['/activos/inventario'], { queryParams: { activoId: activo.id } });
    else if (ev.accion === 'qr') this.pdf.etiquetaQr(activo);
    else this.pdf.actaBaja(activo);
  }

  actaBaja(fila: Record<string, any>): void {
    const activo = this.items.find(a => a.id === fila['id']);
    if (activo) this.pdf.actaBaja(activo);
  }

  get filas() {
    return this.items.map(a => ({
      id: a.id, codigo: a.codigo, nombre: a.nombre, categoria: a.categoria ?? '—',
      calidad: textoCalidad(a.calidad), custodio: [a.custodio?.nombreCompleto, a.custodio?.area].filter(Boolean).join(' · ') || '—',
      fechaBaja: formatearFecha(a.fechaBaja), motivo: a.motivoBaja ?? '—'
    }));
  }

  readonly porPagina = 50;

  alBuscarTexto(texto: string): void { this.q = texto; this.buscar(1); }

  ionViewWillEnter(): void { this.buscar(this.pagina); }

  limpiar(): void {
    this.q = '';
    this.desde = '';
    this.hasta = '';
    this.calidad = '';
    this.buscar();
  }

  buscar(pagina = 1): void {
    this.consulta?.unsubscribe();
    this.pagina = pagina;
    this.error = '';
    this.items = [];
    this.total = 0;
    if (this.desde && this.hasta && this.desde > this.hasta) {
      this.cargando = false;
      this.error = 'La fecha inicial debe ser anterior o igual a la final.';
      return;
    }
    this.cargando = true;
    this.consulta = this.activos.listar({
      estado: 'BAJA', q: this.q, calidad: this.calidad, tipoFecha: 'baja',
      desde: this.desde, hasta: this.hasta, pagina, porPagina: this.porPagina
    }).subscribe({
      next: r => { this.items = r.items; this.total = r.total; this.cargando = false; },
      error: e => { this.cargando = false; this.error = mensajeError(e, 'No se pudieron cargar las bajas.'); }
    });
  }
}
