import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import {
  Almacen, EstadoTransferencia, LoteAlmacen, Transferencia, TransferenciaCabecera
} from '../../../core/models/almacen.model';

interface LineaTransferencia { medicamentoId: number; nombre: string; cantidad: number; disponible: number; }

const ESTADOS: { valor: EstadoTransferencia | 'todos'; etiqueta: string }[] = [
  { valor: 'todos', etiqueta: 'Todas' },
  { valor: 'pendiente', etiqueta: 'Pendientes' },
  { valor: 'en_transito', etiqueta: 'En tránsito' },
  { valor: 'completada', etiqueta: 'Completadas' },
  { valor: 'anulada', etiqueta: 'Anuladas' }
];

@Component({
  standalone: false,
  selector: 'app-transferencias',
  templateUrl: './transferencias.page.html',
  styleUrls: ['./transferencias.page.scss']
})
export class TransferenciasPage implements OnInit {
  readonly estados = ESTADOS;
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nueva' | 'detalle' = 'listado';

  almacenes: Almacen[] = [];
  medicamentos: { mdm_id: number; mdm_nombre_comercial: string }[] = [];
  transferencias: TransferenciaCabecera[] = [];
  seleccionada: Transferencia | null = null;
  filtroEstado: EstadoTransferencia | 'todos' = 'todos';

  // nueva
  origenId: number | null = null;
  destinoId: number | null = null;
  observaciones = '';
  directa = false;
  lineas: LineaTransferencia[] = [];
  stockOrigen: LoteAlmacen[] = [];
  medicamentoId: number | null = null;
  cantidad: number | null = null;

  // recepción: cantidad recibida por línea (trt_id → cantidad)
  recepcion: Record<number, number> = {};

  constructor(
    private almacenService: AlmacenService,
    private clinicoService: ClinicoService,
    private toastService: ToastService,
    private alertController: AlertController,
    private route: ActivatedRoute,
    private pdf: AlmacenPdfService
  ) {}

  ngOnInit(): void {
    this.almacenService.listarAlmacenes().subscribe(a => {
      this.almacenes = a;
      // Llegada desde Reposición: ?destino=ID&origen=ID&medicamento=ID&cantidad=N
      const q = this.route.snapshot.queryParamMap;
      const destino = Number(q.get('destino'));
      const origen = Number(q.get('origen'));
      if (destino && origen) this.prepararDesdeReposicion(origen, destino, Number(q.get('medicamento')), Number(q.get('cantidad')));
    });
    this.clinicoService.listarMedicamentos().subscribe(m =>
      (this.medicamentos = m.map(x => ({ mdm_id: x.mdm_id, mdm_nombre_comercial: x.mdm_nombre_comercial }))));
    this.recargar();
  }

  private prepararDesdeReposicion(origen: number, destino: number, medicamentoId: number, cantidad: number): void {
    this.abrirNueva();
    this.origenId = origen;
    this.destinoId = destino;
    this.almacenService.listarStock({ almacenId: origen }).subscribe(s => {
      this.stockOrigen = s;
      if (medicamentoId && cantidad > 0) {
        const nombre = this.medicamentos.find(m => m.mdm_id === medicamentoId)?.mdm_nombre_comercial ?? `Medicamento #${medicamentoId}`;
        const disponible = this.disponible(medicamentoId);
        this.lineas = [{ medicamentoId, nombre, cantidad: Math.min(cantidad, disponible), disponible }];
      }
    });
  }

  recargar(): void {
    this.cargando = true;
    this.almacenService.listarTransferencias({ estado: this.filtroEstado === 'todos' ? undefined : this.filtroEstado }).subscribe({
      next: t => { this.transferencias = t; this.cargando = false; },
      error: () => { this.cargando = false; this.toastService.error('No se pudieron cargar las transferencias'); }
    });
  }

  etiquetaEstado(e: EstadoTransferencia): string {
    return { pendiente: 'Pendiente', en_transito: 'En tránsito', completada: 'Completada', anulada: 'Anulada' }[e];
  }

  tonoEstado(e: EstadoTransferencia): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
    return { pendiente: 'neutral', en_transito: 'warning', completada: 'success', anulada: 'danger' }[e] as 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  }

  // ── Nueva ───────────────────────────────────────────────────
  abrirNueva(): void {
    this.origenId = null; this.destinoId = null; this.observaciones = ''; this.directa = false; this.lineas = [];
    this.stockOrigen = []; this.medicamentoId = null; this.cantidad = null;
    this.vista = 'nueva';
  }

  volver(): void { this.vista = 'listado'; this.seleccionada = null; this.recepcion = {}; }

  alCambiarOrigen(): void {
    this.lineas = [];
    this.stockOrigen = [];
    if (!this.origenId) return;
    this.almacenService.listarStock({ almacenId: this.origenId }).subscribe(s => (this.stockOrigen = s));
  }

  /** Stock utilizable (sin lotes vencidos) de un medicamento en el origen. */
  disponible(medicamentoId: number): number {
    return this.stockOrigen
      .filter(l => l.lta_medicamento_id === medicamentoId && l.estado !== 'vencido')
      .reduce((s, l) => s + l.lta_existencia, 0);
  }

  get medicamentosConStock(): { mdm_id: number; mdm_nombre_comercial: string; disponible: number }[] {
    return this.medicamentos
      .map(m => ({ ...m, disponible: this.disponible(m.mdm_id) }))
      .filter(m => m.disponible > 0);
  }

  agregarLinea(): void {
    if (!this.medicamentoId || !this.cantidad || !Number.isInteger(this.cantidad) || this.cantidad <= 0) {
      this.toastService.advertencia('Selecciona un medicamento y una cantidad entera mayor a cero');
      return;
    }
    const disponible = this.disponible(this.medicamentoId);
    const yaAgregado = this.lineas.find(l => l.medicamentoId === this.medicamentoId)?.cantidad ?? 0;
    if (this.cantidad + yaAgregado > disponible) {
      this.toastService.advertencia(`Stock insuficiente: disponible ${disponible}${yaAgregado ? ` (ya agregaste ${yaAgregado})` : ''}`);
      return;
    }
    const nombre = this.medicamentos.find(m => m.mdm_id === this.medicamentoId)?.mdm_nombre_comercial ?? '—';
    const existente = this.lineas.find(l => l.medicamentoId === this.medicamentoId);
    this.lineas = existente
      ? this.lineas.map(l => (l === existente ? { ...l, cantidad: l.cantidad + this.cantidad! } : l))
      : [...this.lineas, { medicamentoId: this.medicamentoId, nombre, cantidad: this.cantidad, disponible }];
    this.medicamentoId = null; this.cantidad = null;
  }

  quitarLinea(l: LineaTransferencia): void { this.lineas = this.lineas.filter(x => x !== l); }

  get totalUnidades(): number { return this.lineas.reduce((s, l) => s + l.cantidad, 0); }

  guardar(): void {
    if (!this.origenId || !this.destinoId) { this.toastService.advertencia('Selecciona almacén origen y destino'); return; }
    if (this.origenId === this.destinoId) { this.toastService.advertencia('El origen y el destino no pueden ser el mismo almacén'); return; }
    if (this.lineas.length === 0) { this.toastService.advertencia('Agrega al menos una línea'); return; }
    this.guardando = true;
    this.almacenService.crearTransferencia({
      trc_almacen_origen_id: this.origenId,
      trc_almacen_destino_id: this.destinoId,
      trc_observaciones: this.observaciones,
      trc_directa: this.directa,
      items: this.lineas.map(l => ({ trt_medicamento_id: l.medicamentoId, trt_cantidad: l.cantidad }))
    }).subscribe({
      next: t => {
        this.guardando = false;
        this.toastService.exito(this.directa ? `Transferencia ${t.trc_codigo} realizada` : `Transferencia ${t.trc_codigo} creada: queda pendiente de despacho`);
        this.recargar();
        this.mostrar(t);
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo crear la transferencia');
      }
    });
  }

  // ── Detalle y flujo ─────────────────────────────────────────
  abrirDetalle(t: TransferenciaCabecera): void {
    this.almacenService.obtenerTransferencia(t.trc_id).subscribe({
      next: d => this.mostrar(d),
      error: () => this.toastService.error('No se pudo abrir la transferencia')
    });
  }

  private mostrar(t: Transferencia): void {
    this.seleccionada = t;
    this.recepcion = {};
    for (const d of t.detalles) this.recepcion[d.trt_id] = d.trt_cantidad;
    this.vista = 'detalle';
  }

  private ejecutar(peticion: ReturnType<AlmacenService['despacharTransferencia']>, exito: string): void {
    this.guardando = true;
    peticion.subscribe({
      next: t => { this.guardando = false; this.toastService.exito(exito); this.recargar(); this.mostrar(t); },
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo completar la operación'); }
    });
  }

  despachar(): void {
    if (!this.seleccionada) return;
    this.ejecutar(this.almacenService.despacharTransferencia(this.seleccionada.trc_id), 'Transferencia despachada: el stock salió del origen');
  }

  get hayFaltantesEnRecepcion(): boolean {
    return !!this.seleccionada && this.seleccionada.detalles.some(d => (this.recepcion[d.trt_id] ?? d.trt_cantidad) < d.trt_cantidad);
  }

  recepcionValida(): boolean {
    return !!this.seleccionada && this.seleccionada.detalles.every(d => {
      const v = this.recepcion[d.trt_id];
      return Number.isInteger(v) && v >= 0 && v <= d.trt_cantidad;
    });
  }

  recibir(): void {
    if (!this.seleccionada) return;
    if (!this.recepcionValida()) { this.toastService.advertencia('Revisa las cantidades: deben estar entre 0 y lo despachado'); return; }
    const items = this.seleccionada.detalles.map(d => ({ trt_id: d.trt_id, cantidad: this.recepcion[d.trt_id] }));
    this.ejecutar(
      this.almacenService.recibirTransferencia(this.seleccionada.trc_id, items),
      this.hayFaltantesEnRecepcion ? 'Recepción registrada con faltantes' : 'Transferencia recibida: el stock entró al destino'
    );
  }

  imprimir(): void { if (this.seleccionada) this.pdf.actaTransferencia(this.seleccionada); }

  async anular(): Promise<void> {
    if (!this.seleccionada) return;
    const t = this.seleccionada;
    const alerta = await this.alertController.create({
      header: `Anular ${t.trc_codigo}`,
      message: t.trc_estado === 'en_transito' ? 'El stock despachado volverá al almacén de origen.' : 'No se moverá stock.',
      inputs: [{ name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }],
      buttons: [
        { text: 'Volver', role: 'cancel' },
        {
          text: 'Anular', role: 'destructive',
          handler: (v: { motivo: string }) => {
            if (!v.motivo?.trim()) { this.toastService.advertencia('Indica el motivo de la anulación'); return false; }
            this.ejecutar(this.almacenService.anularTransferencia(t.trc_id, v.motivo.trim()), 'Transferencia anulada');
            return true;
          }
        }
      ]
    });
    await alerta.present();
  }
}
