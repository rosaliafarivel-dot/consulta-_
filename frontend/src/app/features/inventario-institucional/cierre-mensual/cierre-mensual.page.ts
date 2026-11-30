import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { InventarioInstitucionalService } from '../../../core/services/inventario-institucional.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  IinCatalogos, IinCierreDetalle, IinCierreResumen, IinGrupoResumen, IinProductoCierre, IinTotalesCierre
} from '../../../core/models/inventario-institucional.model';

interface Vista {
  periodo: string; almacen: string; almacenId: number; cerrado: boolean; cierreId: number | null; cerradoEn?: string | null; usuario?: string | null; observacion?: string | null;
  totales: IinTotalesCierre; grupos: IinGrupoResumen[]; detalles: IinCierreDetalle[];
}

/** Movimiento mensual fÃ­sico valorado: vista previa del mes, cierre (congela el resultado) y consulta de cierres anteriores. */
@Component({
  standalone: false,
  selector: 'app-cierre-mensual-iin',
  templateUrl: './cierre-mensual.page.html',
  styleUrls: ['./cierre-mensual.page.scss']
})
export class CierreMensualIinPage implements OnInit {
  readonly porPagina = 50;
  puedeEscribir = false;
  catalogos: IinCatalogos | null = null;
  almacenId: number | '' = '';
  cargando = true;
  cierres: IinCierreResumen[] = [];

  periodo = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }).slice(0, 7);
  observacion = '';
  procesando = false;
  vista: Vista | null = null;

  buscar = '';
  soloStock = true;
  pagina = 1;
  producto: IinProductoCierre | null = null;

  constructor(private api: InventarioInstitucionalService, private pdf: PdfInventarioInstitucionalService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void {
    this.puedeEscribir = this.api.puedeEscribir;
    this.api.catalogos().subscribe({ next: c => { this.catalogos = c; this.almacenId = c.almacen_defecto_id ?? ''; }, error: () => this.toast.error('No se pudieron cargar los almacenes') });
    this.recargar();
  }

  recargar(): void {
    this.cargando = true;
    this.api.cierres().subscribe({ next: c => { this.cierres = c; this.cargando = false; }, error: () => { this.cargando = false; this.toast.error('No se pudieron cargar los cierres'); } });
  }

  // â”€â”€ Vista previa / consulta â”€â”€
  previsualizar(): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodo)) { this.toast.advertencia('Selecciona el mes'); return; }
    if (!this.almacenId) { this.toast.advertencia('Selecciona un almacén'); return; }
    this.procesando = true; this.producto = null;
    this.api.previewCierre(this.periodo, Number(this.almacenId)).subscribe({
      next: p => {
        this.procesando = false;
        this.vista = { periodo: p.periodo, almacen: p.almacen, almacenId: Number(this.almacenId), cerrado: p.ya_cerrado, cierreId: p.cierre_id, totales: p.totales, grupos: p.resumen_grupos, detalles: p.detalles };
        this.reiniciarFiltros();
        if (p.ya_cerrado) { this.toast.info('Este mes ya fue cerrado: se muestra el cÃ¡lculo actual. Abre el cierre para ver lo congelado.'); }
      },
      error: err => { this.procesando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo calcular el mes'); }
    });
  }

  abrirCierre(c: IinCierreResumen): void {
    const almacenId = this.catalogos?.almacenes.find(a => a.nombre === c.almacen)?.id;
    if (!almacenId) { this.toast.error('No se encontró el almacén de este cierre'); return; }
    this.almacenId = almacenId;
    this.procesando = true; this.producto = null;
    this.api.cierre(c.id).subscribe({
      next: r => {
        this.procesando = false;
        this.vista = { periodo: r.cierre.periodo, almacen: r.cierre.almacen, almacenId, cerrado: true, cierreId: r.cierre.id, cerradoEn: r.cierre.cerrado_en, usuario: r.cierre.usuario,
          observacion: r.cierre.observacion, totales: r.cierre.totales, grupos: r.resumen_grupos, detalles: r.detalles };
        this.reiniciarFiltros();
      },
      error: () => { this.procesando = false; this.toast.error('No se pudo abrir el cierre'); }
    });
  }

  cerrarVista(): void { this.vista = null; this.producto = null; }
  private reiniciarFiltros(): void { this.buscar = ''; this.soloStock = true; this.pagina = 1; }

  get filtradas(): IinCierreDetalle[] {
    if (!this.vista) { return []; }
    const q = this.buscar.trim().toLowerCase();
    return this.vista.detalles.filter(d =>
      (!this.soloStock || d.saldo_mes_cantidad > 0 || d.egreso_cantidad > 0 || d.total_ingresos_cantidad > 0) &&
      (!q || `${d.codigo ?? ''} ${d.descripcion} ${d.grupo_producto ?? ''}`.toLowerCase().includes(q)));
  }
  get pagina_filas(): IinCierreDetalle[] { return this.filtradas.slice((this.pagina - 1) * this.porPagina, this.pagina * this.porPagina); }
  alFiltrar(): void { this.pagina = 1; }

  verProducto(d: IinCierreDetalle): void {
    if (!d.producto_id || !this.vista) { return; }
    this.api.productoCierre(d.producto_id, this.vista.periodo.slice(0, 7), this.vista.almacenId).subscribe({ next: p => this.producto = p, error: () => this.toast.error('No se pudo calcular el producto') });
  }

  // â”€â”€ Cierre â”€â”€
  async confirmarCierre(): Promise<void> {
    if (!this.vista || this.vista.cerrado) { return; }
    const alerta = await this.alertas.create({
      header: `Cerrar ${this.vista.periodo.slice(0, 7)}`,
      message: 'El resultado queda CONGELADO como documento histÃ³rico: ingresos o salidas posteriores no lo modificarÃ¡n, y no se podrÃ¡n registrar movimientos con fecha dentro de este mes (salvo el administrador).',
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Cerrar mes', role: 'confirm' }]
    });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role !== 'confirm') { return; }
    this.procesando = true;
    this.api.cerrarMes({ periodo: this.vista.periodo.slice(0, 7), almacen_id: this.vista.almacenId, observacion: this.observacion.trim() || undefined }).subscribe({
      next: r => { this.procesando = false; this.toast.exito(r.mensaje); this.vista = null; this.observacion = ''; this.recargar(); },
      error: err => { this.procesando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo cerrar el mes'); }
    });
  }

  // â”€â”€ Exportar â”€â”€
  exportarPdf(): void {
    if (!this.vista) { return; }
    const filas = this.filtradas;
    if (!filas.length) { this.toast.advertencia('No hay Ã­tems con los filtros actuales'); return; }
    if (filas.length > 1000) { this.toast.advertencia(`Son ${filas.length} Ã­tems: filtra hasta 1000 para PDF o usa Excel para el cierre completo`); return; }
    void this.pdf.cierre(this.vista.periodo, this.vista.almacen, filas, this.vista.grupos, this.vista.totales);
  }
  exportarExcel(): void {
    if (!this.vista) { return; }
    this.pdf.csv(`cierre-mensual-${this.vista.periodo.slice(0, 7)}`,
      ['Partida', 'CÃ³digo', 'DescripciÃ³n', 'Forma', 'Grupo', 'Saldo ant. cant.', 'Saldo ant. precio', 'Saldo ant. importe', 'Transf. cant.', 'Transf. precio', 'Transf. importe',
        'Compra cant.', 'Compra precio', 'Compra importe', 'Total ingr. cant.', 'Total ingr. precio', 'Total ingr. importe', 'Egreso cant.', 'Egreso importe', 'Saldo cant.', 'Saldo precio', 'Saldo importe'],
      this.filtradas.map(d => [d.partida_codigo ?? '', d.codigo ?? '', d.descripcion, d.forma_farmaceutica ?? '', d.grupo_producto ?? '', d.saldo_anterior_cantidad, d.saldo_anterior_precio,
        d.saldo_anterior_importe, d.transferencia_cantidad, d.transferencia_precio, d.transferencia_importe, d.compra_local_cantidad, d.compra_local_precio, d.compra_local_importe,
        d.total_ingresos_cantidad, d.total_ingresos_precio, d.total_ingresos_importe, d.egreso_cantidad, d.egreso_importe, d.saldo_mes_cantidad, d.saldo_mes_precio, d.saldo_mes_importe]));
  }
}



