import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import { Almacen, EstadoInventario, InventarioFisico, InventarioFisicoCabecera } from '../../../core/models/almacen.model';

@Component({
  standalone: false,
  selector: 'app-inventario-fisico',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' | 'programar' | 'conteo' = 'listado';

  almacenes: Almacen[] = [];
  inventarios: InventarioFisicoCabecera[] = [];
  inventariosMensuales: InventarioFisicoCabecera[] = [];
  actual: InventarioFisico | null = null;
  periodoMes = '';
  fechaProgramada = '';

  // nuevo
  almacenId: number | null = null;
  ciego = false;
  observaciones = '';

  // conteo: lo digitado por línea (ifd_id → texto) y observaciones
  conteo: Record<number, number | string | null> = {};
  notas: Record<number, string> = {};
  busqueda = '';
  soloPendientes = false;

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private alertController: AlertController,
    private pdf: AlmacenPdfService
  ) {}

  ngOnInit(): void {
    this.periodoMes = this.mesActual();
    this.actualizarFechaProgramada();
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.recargar();
  }

  private mesActual(): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
  }

  private fechaFinalDelMes(mes: string): string {
    const [anio, numeroMes] = mes.split('-').map(Number);
    return new Date(Date.UTC(anio, numeroMes, 0)).toISOString().slice(0, 10);
  }

  actualizarFechaProgramada(): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodoMes)) return;
    this.fechaProgramada = this.fechaFinalDelMes(this.periodoMes);
  }

  recargar(): void {
    this.cargando = true;
    this.almacenService.listarInventarios().subscribe({
      next: i => { this.inventarios = i; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudieron cargar los inventarios'); }
    });
    this.cargarMensuales();
  }

  cargarMensuales(): void {
    if (!this.periodoMes) return;
    this.almacenService.listarInventarios({ periodoMes: this.periodoMes }).subscribe({
      next: lista => this.inventariosMensuales = lista,
      error: () => this.toastService.error('No se pudo cargar el inventario mensual')
    });
  }

  etiquetaEstado(e: EstadoInventario): string { return { programado: 'Programado', abierto: 'En conteo', cerrado: 'Cerrado', anulado: 'Anulado' }[e]; }
  tonoEstado(e: EstadoInventario): 'warning' | 'success' | 'danger' { return ({ programado: 'warning', abierto: 'warning', cerrado: 'success', anulado: 'danger' } as const)[e]; }

  abrirNuevo(): void { this.almacenId = null; this.ciego = false; this.observaciones = ''; this.vista = 'nuevo'; }
  abrirProgramacionMensual(): void { this.almacenId = null; this.ciego = false; this.observaciones = ''; this.actualizarFechaProgramada(); this.vista = 'programar'; }
  volver(): void { this.vista = 'listado'; this.actual = null; this.recargar(); }

  programarMensual(): void {
    if (!this.almacenId) { this.toastService.advertencia('Selecciona el almacén'); return; }
    this.guardando = true;
    this.almacenService.programarInventarioMensual({
      almacenId: this.almacenId, periodoMes: this.periodoMes, fechaProgramada: this.fechaProgramada,
      ciego: this.ciego, observaciones: this.observaciones
    }).subscribe({
      next: inv => { this.guardando = false; this.toastService.exito(`Conteo de ${this.periodoMes} programado`); this.vista = 'listado'; this.cargarMensuales(); },
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo programar el conteo'); }
    });
  }

  async iniciarProgramado(i: InventarioFisicoCabecera): Promise<void> {
    const alerta = await this.alertController.create({
      header: `Iniciar ${i.ifc_codigo}`,
      message: 'Al iniciar se guardará el saldo de cada lote como referencia. Haz el conteo físico ese día para que el corte mensual sea correcto.',
      buttons: [
        { text: 'Ahora no', role: 'cancel' },
        { text: 'Iniciar conteo', handler: () => {
          this.guardando = true;
          this.almacenService.iniciarInventarioProgramado(i.ifc_id).subscribe({
            next: inv => { this.guardando = false; this.toastService.exito('Conteo mensual iniciado'); this.mostrar(inv); },
            error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo iniciar el conteo'); }
          });
        } }
      ]
    });
    await alerta.present();
  }

  imprimirCorte(i: InventarioFisicoCabecera): void {
    this.almacenService.obtenerInventario(i.ifc_id).subscribe({
      next: inv => this.pdf.actaInventario(inv),
      error: () => this.toastService.error('No se pudo abrir el corte mensual')
    });
  }

  iniciar(): void {
    if (!this.almacenId) { this.toastService.advertencia('Selecciona el almacén'); return; }
    this.guardando = true;
    this.almacenService.abrirInventario({ ifc_almacen_id: this.almacenId, ifc_ciego: this.ciego, ifc_observaciones: this.observaciones }).subscribe({
      next: inv => { this.guardando = false; this.toastService.exito(`Inventario ${inv.ifc_codigo} abierto`); this.mostrar(inv); },
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo abrir el inventario'); }
    });
  }

  abrirDetalle(i: InventarioFisicoCabecera): void {
    if (i.ifc_estado === 'programado') { this.toastService.advertencia('Inicia el conteo en la fecha programada para registrar los lotes'); return; }
    this.almacenService.obtenerInventario(i.ifc_id).subscribe({
      next: inv => this.mostrar(inv),
      error: () => this.toastService.error('No se pudo abrir el inventario')
    });
  }

  private mostrar(inv: InventarioFisico): void {
    this.actual = inv;
    this.conteo = {};
    this.notas = {};
    for (const d of inv.detalles) { this.conteo[d.ifd_id] = d.ifd_existencia_contada; this.notas[d.ifd_id] = d.ifd_observaciones; }
    this.vista = 'conteo';
  }

  get editable(): boolean { return this.actual?.ifc_estado === 'abierto'; }

  get filas() {
    const q = this.busqueda.trim().toLowerCase();
    return (this.actual?.detalles ?? []).filter(d =>
      (!q || d.medicamento.toLowerCase().includes(q) || d.lote.toLowerCase().includes(q) || d.medicamento_codigo.toLowerCase().includes(q)) &&
      (!this.soloPendientes || this.conteo[d.ifd_id] === null || this.conteo[d.ifd_id] === '' || this.conteo[d.ifd_id] === undefined));
  }

  private valida(v: number | string | null | undefined): boolean {
    if (v === null || v === undefined || v === '') return true; // sin contar
    const n = Number(v);
    return Number.isInteger(n) && n >= 0;
  }

  get hayInvalidos(): boolean { return Object.values(this.conteo).some(v => !this.valida(v)); }
  get contadas(): number { return Object.values(this.conteo).filter(v => v !== null && v !== '' && v !== undefined).length; }
  get total(): number { return this.actual?.detalles.length ?? 0; }

  /** Diferencia en vivo contra la existencia congelada (solo si el conteo no es ciego). */
  diferenciaEnVivo(d: { ifd_id: number; ifd_existencia_sistema: number | null }): number | null {
    const v = this.conteo[d.ifd_id];
    if (d.ifd_existencia_sistema === null || v === null || v === '' || v === undefined || !this.valida(v)) return null;
    return Number(v) - d.ifd_existencia_sistema;
  }

  private itemsConteo() {
    return (this.actual?.detalles ?? []).map(d => {
      const v = this.conteo[d.ifd_id];
      return { ifd_id: d.ifd_id, cantidad: v === null || v === '' || v === undefined ? null : Number(v), observaciones: this.notas[d.ifd_id] ?? '' };
    });
  }

  guardar(): void {
    if (!this.actual) return;
    if (this.hayInvalidos) { this.toastService.advertencia('Hay cantidades inválidas: deben ser enteros mayores o iguales a cero'); return; }
    this.guardando = true;
    this.almacenService.guardarConteos(this.actual.ifc_id, this.itemsConteo()).subscribe({
      next: inv => { this.guardando = false; this.toastService.exito('Conteos guardados'); this.mostrar(inv); },
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudieron guardar los conteos'); }
    });
  }

  async cerrar(): Promise<void> {
    if (!this.actual) return;
    if (this.hayInvalidos) { this.toastService.advertencia('Hay cantidades inválidas'); return; }
    const sinContar = this.total - this.contadas;
    const alerta = await this.alertController.create({
      header: `Cerrar ${this.actual.ifc_codigo}`,
      message: `Se guardarán los conteos y las diferencias se ajustarán en el kardex. `
        + (sinContar ? `${sinContar} lote(s) sin contar no se modificarán. ` : '') + 'Esta operación no se puede deshacer.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Cerrar y ajustar', role: 'destructive', handler: () => this.cerrarConfirmado() }
      ]
    });
    await alerta.present();
  }

  private cerrarConfirmado(): void {
    if (!this.actual) return;
    const id = this.actual.ifc_id;
    this.guardando = true;
    // Primero se guardan los conteos digitados y luego se cierra.
    this.almacenService.guardarConteos(id, this.itemsConteo()).subscribe({
      next: () => this.almacenService.cerrarInventario(id).subscribe({
        next: inv => { this.guardando = false; this.toastService.exito('Inventario cerrado y ajustes aplicados'); this.mostrar(inv); },
        error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo cerrar el inventario'); }
      }),
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudieron guardar los conteos'); }
    });
  }

  /** Abierto: hoja de conteo para llevar al almacén. Cerrado: acta con diferencias. */
  imprimir(): void { if (this.actual) this.pdf.actaInventario(this.actual); }

  async anular(): Promise<void> {
    if (!this.actual) return;
    const inv = this.actual;
    const alerta = await this.alertController.create({
      header: `Anular ${inv.ifc_codigo}`,
      message: 'No se moverá stock.',
      inputs: [{ name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }],
      buttons: [
        { text: 'Volver', role: 'cancel' },
        {
          text: 'Anular', role: 'destructive',
          handler: (v: { motivo: string }) => {
            if (!v.motivo?.trim()) { this.toastService.advertencia('Indica el motivo'); return false; }
            this.almacenService.anularInventario(inv.ifc_id, v.motivo.trim()).subscribe({
              next: r => { this.toastService.exito('Inventario anulado'); this.mostrar(r); },
              error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo anular')
            });
            return true;
          }
        }
      ]
    });
    await alerta.present();
  }
}
