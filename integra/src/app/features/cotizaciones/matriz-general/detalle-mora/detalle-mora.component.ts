import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { DetalleMoraService } from './detalle-mora.service';
import {
  AccionMora,
  CanalNotificacion,
  ConsultaDetalleMora,
  EmpresaMora,
  NotificacionMoraRegistro,
  VistaPreviaNotificacion
} from './detalle-mora.model';

const NOMBRES_CANAL: Record<CanalNotificacion, string> = {
  EMAIL: 'Correo',
  WHATSAPP: 'WhatsApp',
  CIUDADANIA_DIGITAL: 'Ciudadanía Digital'
};

@Component({
  standalone: false,
  selector: 'app-matriz-general-detalle-mora',
  templateUrl: './detalle-mora.component.html',
  styleUrls: ['./detalle-mora.component.scss']
})
export class DetalleMoraComponent implements OnInit, OnDestroy {
  private readonly api = inject(DetalleMoraService);
  private readonly destruir = new Subject<void>();
  private consulta?: Subscription;
  private modalSub?: Subscription;
  readonly form = inject(FormBuilder).nonNullable.group({ q: '', tipo: 'TODOS', accion: 'TODAS' });
  readonly acciones: { codigo: AccionMora; nombre: string }[] = [
    { codigo: 'NOTA_DE_AVISO', nombre: 'Nota de Aviso' },
    { codigo: 'NOTA_DE_CARGO', nombre: 'Nota de Cargo' },
    { codigo: 'PROCESO_COACTIVO', nombre: 'Proceso Coactivo' },
    { codigo: 'PLAN_DE_PAGOS', nombre: 'Plan de Pagos' }
  ];
  resultado: ConsultaDetalleMora | null = null;
  cargando = false;
  ejecutandoAuto = false;
  error = '';
  avisoAuto = '';
  abiertos = new Set<number>();
  private tipos: string[] = [];

  empresaModal: EmpresaMora | null = null;
  cargandoModal = false;
  enviandoManual = false;
  errorModal = '';
  avisoModal = '';
  vistaPrevia: VistaPreviaNotificacion | null = null;
  historial: NotificacionMoraRegistro[] = [];
  canalesSeleccionados = new Set<CanalNotificacion>();
  forzarReenvio = false;
  whatsappUrlDemo: string | null = null;

  get opcionesTipo(): string[] { return this.tipos; }

  ngOnInit(): void {
    this.cargar();
    this.form.controls.q.valueChanges.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargar());
    this.form.controls.tipo.valueChanges.pipe(takeUntil(this.destruir)).subscribe(() => this.cargar());
    this.form.controls.accion.valueChanges.pipe(takeUntil(this.destruir)).subscribe(() => this.cargar());
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.modalSub?.unsubscribe();
    this.destruir.next();
    this.destruir.complete();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.empresaModal) this.cerrarNotificacion(); }

  cargar(): void {
    this.consulta?.unsubscribe();
    this.cargando = true; this.error = ''; this.abiertos.clear();
    const f = this.form.getRawValue();
    this.consulta = this.api.listar({ q: f.q.trim(), tipo: f.tipo === 'TODOS' ? '' : f.tipo, accion: f.accion === 'TODAS' ? '' : f.accion })
      .pipe(takeUntil(this.destruir)).subscribe({
        next: r => { this.resultado = r; if (r.tipos.length) this.tipos = r.tipos; this.cargando = false; },
        error: () => { this.cargando = false; this.error = 'No se pudo cargar el detalle de mora. Intente nuevamente.'; }
      });
  }

  ejecutarNotificacionesAutomaticas(): void {
    if (this.ejecutandoAuto) return;
    this.ejecutandoAuto = true;
    this.error = '';
    this.avisoAuto = '';
    this.api.ejecutarAutomaticas().pipe(takeUntil(this.destruir)).subscribe({
      next: r => {
        this.ejecutandoAuto = false;
        const procesadas = r.enviadas + r.simuladas;
        this.avisoAuto = `Barrido completado (${r.evaluadas} empresas evaluadas): ${procesadas} enviadas/simuladas, ${r.omitidasPorDuplicado} omitidas por ya notificadas${r.fallidas ? `, ${r.fallidas} fallidas` : ''}.`;
        this.cargar();
      },
      error: () => {
        this.ejecutandoAuto = false;
        this.error = 'No se pudo ejecutar el barrido automático de notificaciones.';
      }
    });
  }

  /** Un clic filtra por esa acción; otro clic sobre la misma tarjeta limpia el filtro. */
  filtrarPorAccion(codigo: AccionMora | ''): void {
    const actual = this.form.controls.accion.value;
    this.form.controls.accion.setValue(!codigo || actual === codigo ? 'TODAS' : codigo);
  }

  alternar(e: EmpresaMora): void { if (this.abiertos.has(e.empresaId)) this.abiertos.delete(e.empresaId); else this.abiertos.add(e.empresaId); }
  trackEmpresa(_: number, e: EmpresaMora): number { return e.empresaId; }

  nombreCanal(canal: CanalNotificacion): string { return NOMBRES_CANAL[canal] || canal; }

  resumenNotificacion(e: EmpresaMora): string {
    const u = e.ultimaNotificacion;
    if (!u || !u.canales.length) return 'Pendiente de notificar';
    return `Notificado · ${u.canales.map(c => this.nombreCanal(c)).join(' / ')}`;
  }

  abrirNotificacion(e: EmpresaMora): void {
    this.modalSub?.unsubscribe();
    this.empresaModal = e;
    this.cargandoModal = true;
    this.errorModal = '';
    this.avisoModal = '';
    this.vistaPrevia = null;
    this.historial = [];
    this.canalesSeleccionados.clear();
    this.forzarReenvio = false;
    this.whatsappUrlDemo = null;

    this.modalSub = forkJoin({
      vista: this.api.vistaPrevia(e.empresaId),
      historial: this.api.historialNotificaciones(e.empresaId)
    }).pipe(takeUntil(this.destruir)).subscribe({
      next: ({ vista, historial }) => {
        this.vistaPrevia = vista;
        this.historial = historial;
        vista.canales.filter(c => c.habilitado).forEach(c => this.canalesSeleccionados.add(c.canal));
        this.cargandoModal = false;
      },
      error: () => {
        this.cargandoModal = false;
        this.errorModal = 'No se pudo cargar la vista previa ni el historial de notificaciones.';
      }
    });
  }

  cerrarNotificacion(): void {
    this.modalSub?.unsubscribe();
    this.empresaModal = null;
    this.vistaPrevia = null;
    this.historial = [];
    this.whatsappUrlDemo = null;
  }

  alternarCanal(canal: CanalNotificacion): void {
    if (this.canalesSeleccionados.has(canal)) this.canalesSeleccionados.delete(canal);
    else this.canalesSeleccionados.add(canal);
  }

  enviarNotificacion(): void {
    if (!this.empresaModal || this.enviandoManual) return;
    const canales = [...this.canalesSeleccionados];
    if (!canales.length) {
      this.errorModal = 'Seleccione al menos un canal disponible para notificar.';
      return;
    }
    this.enviandoManual = true;
    this.errorModal = '';
    this.avisoModal = '';
    this.whatsappUrlDemo = null;
    const empresaId = this.empresaModal.empresaId;

    this.api.notificarEmpresa(empresaId, canales, this.forzarReenvio).pipe(takeUntil(this.destruir)).subscribe({
      next: res => {
        this.enviandoManual = false;
        this.whatsappUrlDemo = res.whatsappUrl;
        const omitidas = res.resultados.filter(r => r.resultado === 'OMITIDA_DUPLICADO').length;
        const enviadas = res.resultados.filter(r => ['ENVIADO', 'SIMULADO'].includes(r.resultado)).length;
        if (omitidas && !enviadas) {
          this.avisoModal = 'La empresa ya fue notificada en esta etapa. Active "Forzar reenvío" si desea volver a enviar.';
        } else {
          this.avisoModal = `Notificación procesada (${enviadas} canal(es)).${omitidas ? ` ${omitidas} omitida(s) por duplicado.` : ''}`;
        }
        this.api.historialNotificaciones(empresaId).pipe(takeUntil(this.destruir)).subscribe({
          next: h => { this.historial = h; }
        });
        this.cargar();
      },
      error: (err) => {
        this.enviandoManual = false;
        this.errorModal = err?.error?.message || 'No se pudo enviar la notificación.';
      }
    });
  }
}
