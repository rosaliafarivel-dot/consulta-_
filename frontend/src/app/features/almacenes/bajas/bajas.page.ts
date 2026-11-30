import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import { Almacen, Baja, BajaCabecera, LoteAlmacen, MotivoBaja } from '../../../core/models/almacen.model';

interface LineaBaja { lote: LoteAlmacen; cantidad: number; }

@Component({
  standalone: false,
  selector: 'app-bajas-almacen',
  templateUrl: './bajas.page.html',
  styleUrls: ['./bajas.page.scss']
})
export class BajasPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nueva' | 'detalle' = 'listado';

  almacenes: Almacen[] = [];
  motivos: MotivoBaja[] = [];
  bajas: BajaCabecera[] = [];
  seleccionada: Baja | null = null;

  almacenId: number | null = null;
  motivo = '';
  observaciones = '';
  stockAlmacen: LoteAlmacen[] = [];
  lineas: LineaBaja[] = [];
  loteId: number | null = null;
  cantidad: number | null = null;

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private alertController: AlertController,
    private pdf: AlmacenPdfService
  ) {}

  ngOnInit(): void {
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.almacenService.motivosBaja().subscribe(m => (this.motivos = m));
    this.recargar();
  }

  recargar(): void {
    this.cargando = true;
    this.almacenService.listarBajas().subscribe({
      next: b => { this.bajas = b; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudieron cargar las bajas'); }
    });
  }

  abrirNueva(): void {
    this.almacenId = null; this.motivo = ''; this.observaciones = ''; this.stockAlmacen = [];
    this.lineas = []; this.loteId = null; this.cantidad = null;
    this.vista = 'nueva';
  }

  volver(): void { this.vista = 'listado'; this.seleccionada = null; }

  alCambiarAlmacen(): void {
    this.lineas = [];
    this.stockAlmacen = [];
    if (!this.almacenId) return;
    this.almacenService.listarStock({ almacenId: this.almacenId }).subscribe(s => (this.stockAlmacen = s));
  }

  get vencidos(): LoteAlmacen[] { return this.stockAlmacen.filter(l => l.estado === 'vencido'); }
  get unidadesVencidas(): number { return this.vencidos.reduce((s, l) => s + l.lta_existencia, 0); }
  get valorVencido(): number { return this.vencidos.reduce((s, l) => s + l.valor, 0); }

  etiquetaLote(l: LoteAlmacen): string {
    const venc = l.estado === 'vencido' ? ' · VENCIDO' : '';
    return `${l.medicamento} — lote ${l.lta_lote} (${l.lta_existencia} u., vence ${l.lta_fecha_vencimiento})${venc}`;
  }

  agregarLinea(): void {
    const lote = this.stockAlmacen.find(l => l.lta_id === this.loteId);
    if (!lote || !this.cantidad || !Number.isInteger(this.cantidad) || this.cantidad <= 0) {
      this.toastService.advertencia('Selecciona un lote y una cantidad entera mayor a cero');
      return;
    }
    const yaAgregado = this.lineas.find(l => l.lote.lta_id === lote.lta_id)?.cantidad ?? 0;
    if (this.cantidad + yaAgregado > lote.lta_existencia) {
      this.toastService.advertencia(`El lote solo tiene ${lote.lta_existencia} unidades`);
      return;
    }
    this.lineas = yaAgregado
      ? this.lineas.map(l => (l.lote.lta_id === lote.lta_id ? { ...l, cantidad: l.cantidad + this.cantidad! } : l))
      : [...this.lineas, { lote, cantidad: this.cantidad }];
    this.loteId = null; this.cantidad = null;
  }

  quitarLinea(l: LineaBaja): void { this.lineas = this.lineas.filter(x => x !== l); }

  get totalUnidades(): number { return this.lineas.reduce((s, l) => s + l.cantidad, 0); }
  get totalValor(): number { return this.lineas.reduce((s, l) => s + l.cantidad * l.lote.lta_costo_unitario, 0); }

  guardar(): void {
    if (!this.almacenId) { this.toastService.advertencia('Selecciona el almacén'); return; }
    if (!this.motivo) { this.toastService.advertencia('Selecciona el motivo de la baja'); return; }
    if (this.motivo === 'otro' && !this.observaciones.trim()) { this.toastService.advertencia('Con motivo «otro» las observaciones son obligatorias'); return; }
    if (this.lineas.length === 0) { this.toastService.advertencia('Agrega al menos un lote'); return; }
    this.enviar({
      baj_almacen_id: this.almacenId, baj_motivo: this.motivo, baj_observaciones: this.observaciones,
      items: this.lineas.map(l => ({ bjd_lote_id: l.lote.lta_id, bjd_cantidad: l.cantidad }))
    });
  }

  /** Atajo: da de baja de una vez todos los lotes vencidos con saldo del almacén elegido. */
  async bajaDeVencidos(): Promise<void> {
    if (!this.almacenId || this.vencidos.length === 0) return;
    const alerta = await this.alertController.create({
      header: 'Dar de baja todos los vencidos',
      message: `${this.vencidos.length} lote(s), ${this.unidadesVencidas} unidades, valor ${this.valorVencido.toFixed(2)}. Esta operación no se puede deshacer.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar baja', role: 'destructive',
          handler: () => this.enviar({ baj_almacen_id: this.almacenId!, baj_motivo: 'vencido', baj_observaciones: this.observaciones, baj_incluir_vencidos: true })
        }
      ]
    });
    await alerta.present();
  }

  private enviar(datos: Parameters<AlmacenService['crearBaja']>[0]): void {
    this.guardando = true;
    this.almacenService.crearBaja(datos).subscribe({
      next: b => {
        this.guardando = false;
        this.toastService.exito(`Baja ${b.baj_codigo} registrada`);
        this.recargar();
        this.seleccionada = b;
        this.vista = 'detalle';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la baja');
      }
    });
  }

  imprimir(): void { if (this.seleccionada) this.pdf.actaBaja(this.seleccionada); }

  abrirDetalle(b: BajaCabecera): void {
    this.almacenService.obtenerBaja(b.baj_id).subscribe({
      next: d => { this.seleccionada = d; this.vista = 'detalle'; },
      error: () => this.toastService.error('No se pudo abrir la baja')
    });
  }
}
