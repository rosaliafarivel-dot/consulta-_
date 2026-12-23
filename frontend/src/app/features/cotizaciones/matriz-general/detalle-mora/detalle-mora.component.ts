import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { DetalleMoraService } from './detalle-mora.service';
import {
  CanalNotificacion,
  ConsultaDetalleMora,
  EmpresaArchivoMora,
  EmpresaMora,
  EstadoPrincipalMora,
  EtapaNotificable,
  NOMBRES_ESTADO_MORA,
  NotificacionMoraRegistro,
  VistaPreviaNotificacion,
  VistaEmpresaMora
} from './detalle-mora.model';

interface SegmentoMora {
  estado: EstadoPrincipalMora;
  cantidad: number;
  porcentaje: number;
  inicio: number;
}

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
  private readonly route = inject(ActivatedRoute);
  private readonly destruir = new Subject<void>();
  private consulta?: Subscription;
  private modalSub?: Subscription;
  private archivoSub?: Subscription;
  readonly form = inject(FormBuilder).nonNullable.group({ q: '', tipo: 'TODOS' });
  readonly nombresEstado = NOMBRES_ESTADO_MORA;
  readonly categorias = [
    { codigo: 'TODAS', nombre: 'Empresas en mora', campo: 'totalEmpresasEnMora', icono: 'business-outline' },
    { codigo: 'NOTA_DE_AVISO', nombre: 'Notas de Aviso', campo: 'empresasConNotaAviso', icono: 'mail-outline' },
    { codigo: 'NOTA_DE_CARGO', nombre: 'Notas de Cobro', campo: 'empresasConNotaCargo', icono: 'document-text-outline' },
    { codigo: 'PROCESO_COACTIVO', nombre: 'Informe Coactivo', campo: 'empresasEnProcesoCoactivo', icono: 'folder-open-outline' },
    { codigo: 'PLAN_DE_PAGOS', nombre: 'Plan de Pagos', campo: 'empresasEnPlanPagos', icono: 'calendar-outline' },
    { codigo: 'CONGELAMIENTO', nombre: 'Congelos', campo: 'empresasCongeladas', icono: 'lock-closed-outline' }
  ] as const;
  accion = 'TODAS';
  principal?: EstadoPrincipalMora;
  destacado?: EstadoPrincipalMora;
  segmentos: SegmentoMora[] = [];
  resultado: ConsultaDetalleMora | null = null;
  cargando = false;
  ejecutandoAuto = false;
  error = '';
  avisoAuto = '';
  empresaDetalle: EmpresaMora | null = null;
  vistaEmpresa: VistaEmpresaMora = 'resumen';
  private tipos: string[] = [];
  consultaArchivo = '';
  resultadosArchivo: EmpresaArchivoMora[] | null = null;
  cargandoArchivo = false;
  errorArchivo = '';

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

  private contarDocumentosMora(e: EmpresaMora): { na: number; nc: number; ic: number } {
    const avisos = new Set<string>();
    const cargos = new Set<string>();
    const informes = new Set<string>((e.informes || []).map(i => i.numeroInforme).filter(Boolean));
    for (const p of e.detallePeriodos || []) {
      if (p.aviso?.numeroNota) avisos.add(p.aviso.numeroNota);
      if (p.cargo?.numeroNota) cargos.add(p.cargo.numeroNota);
      if (p.informe?.numeroInforme) informes.add(p.informe.numeroInforme);
    }
    return { na: avisos.size, nc: cargos.size, ic: informes.size };
  }

  pildorasDocumentosMora(e: EmpresaMora): { clave: string; etapa: EstadoPrincipalMora; cantidad: number; titulo: string }[] {
    const { na, nc, ic } = this.contarDocumentosMora(e);
    const items: { clave: string; etapa: EstadoPrincipalMora; cantidad: number; titulo: string }[] = [];
    if (ic) items.push({ clave: 'IC', etapa: 'PROCESO_COACTIVO', cantidad: ic, titulo: `${ic} ${ic === 1 ? 'Informe Coactivo' : 'Informes Coactivos'}` });
    if (nc) items.push({ clave: 'NC', etapa: 'NOTA_DE_CARGO', cantidad: nc, titulo: `${nc} ${nc === 1 ? 'Nota de Cobro' : 'Notas de Cobro'}` });
    if (na) items.push({ clave: 'NA', etapa: 'NOTA_DE_AVISO', cantidad: na, titulo: `${na} ${na === 1 ? 'Nota de Aviso' : 'Notas de Aviso'}` });
    return items;
  }

  badgeNotificacion(e: EmpresaMora): { tipo: 'NOTIFICADO' | 'PENDIENTE' | 'INTERNO'; texto: string } | null {
    if (e.estadoPrincipal === 'PROCESO_COACTIVO' || e.estadoPrincipal === 'CONGELAMIENTO') {
      return { tipo: 'INTERNO', texto: 'Solo interno' };
    }
    if (e.estadoPrincipal === 'PLAN_DE_PAGOS') return null;
    const notif = e.ultimaNotificacion;
    const notificado = Boolean(
      notif &&
      ['ENVIADO', 'SIMULADO'].includes(notif.estado) &&
      (notif.etapaAccion === e.estadoPrincipal || e.estadoPrincipal === 'MORA_INICIAL')
    );
    if (notificado && notif) {
      const canales = notif.canales.length
        ? notif.canales.map(c => this.nombreCanal(c)).join(', ')
        : 'Registrado';
      const fecha = this.formatearDiaMes(notif.fecha);
      return { tipo: 'NOTIFICADO', texto: `✓ Notificado · ${canales}${fecha ? ' · ' + fecha : ''}` };
    }
    if (e.estadoPrincipal === 'NOTA_DE_AVISO' || e.estadoPrincipal === 'NOTA_DE_CARGO') {
      return { tipo: 'PENDIENTE', texto: 'Pendiente de notificar' };
    }
    return null;
  }

  private formatearDiaMes(iso: string): string {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';
    return new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit' }).format(fecha);
  }

  ngOnInit(): void {
    this.cargar();
    this.route.queryParamMap.pipe(takeUntil(this.destruir)).subscribe(params => {
      const id = Number(params.get('empresaId'));
      if (!Number.isInteger(id) || id < 1) return;
      const vistaParam = params.get('vista') as VistaEmpresaMora | null;
      const vistasValidas: VistaEmpresaMora[] = ['resumen', 'periodos', 'notas', 'historico', 'planes', 'juridico'];
      const vista: VistaEmpresaMora = vistaParam && vistasValidas.includes(vistaParam) ? vistaParam : 'periodos';
      this.api.empresa(id).pipe(takeUntil(this.destruir)).subscribe({
        next: empresa => this.abrirEmpresa(empresa, vista),
        error: () => {
          this.error = 'No se pudo abrir el detalle de mora de la empresa seleccionada.';
        }
      });
    });
    this.form.controls.q.valueChanges.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargar());
    this.form.controls.tipo.valueChanges.pipe(takeUntil(this.destruir)).subscribe(() => this.cargar());
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.modalSub?.unsubscribe();
    this.archivoSub?.unsubscribe();
    this.destruir.next();
    this.destruir.complete();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.empresaModal) this.cerrarNotificacion(); }

  incluirSinMovimientos = false;

  cargar(pagina = 1): void {
    this.consulta?.unsubscribe();
    this.cargando = true; this.error = '';
    const f = this.form.getRawValue();
    this.consulta = this.api.listar({ pagina, registradas: this.incluirSinMovimientos ? '' : '1', q: f.q.trim(), tipo: f.tipo === 'TODOS' ? '' : f.tipo,
      accion: this.accion === 'TODAS' ? '' : this.accion, principal: this.principal })
      .pipe(takeUntil(this.destruir)).subscribe({
        next: r => {
          this.resultado = r;
          this.tipos = r.tipos;
          this.crearSegmentos(r);
          this.cargando = false;
        },
        error: () => { this.cargando = false; this.error = 'No se pudo cargar el detalle de mora. Intente nuevamente.'; }
      });
  }

  ejecutarNotificacionesAutomaticas(): void {
    if (this.ejecutandoAuto || !window.confirm('¿Ejecutar las notificaciones para todos los empleadores elegibles? Los filtros de la tabla no limitan el envío.')) return;
    this.ejecutandoAuto = true;
    this.error = '';
    this.avisoAuto = '';
    this.api.ejecutarAutomaticas().pipe(takeUntil(this.destruir)).subscribe({
      next: r => {
        this.ejecutandoAuto = false;

        this.avisoAuto = `Barrido completado (${r.evaluadas} empresas evaluadas): ${r.enviadas} enviadas y ${r.simuladas} simuladas, ${r.omitidasPorDuplicado} omitidas por ya notificadas${r.fallidas ? `, ${r.fallidas} fallidas` : ''}.`;
        this.cargar();
      },
      error: () => {
        this.ejecutandoAuto = false;
        this.error = 'No se pudo ejecutar el barrido automático de notificaciones.';
      }
    });
  }

  filtrarPorAccion(codigo: string): void {
    const destino = codigo === this.accion ? 'TODAS' : codigo;
    if (destino === this.accion && !this.principal) return;
    this.accion = destino;
    this.principal = undefined;
    this.cargar();
  }

  filtrarPorPrincipal(estado: EstadoPrincipalMora): void {
    this.principal = this.principal === estado ? undefined : estado;
    this.accion = 'TODAS';
    this.cargar();
  }

  private crearSegmentos(datos: ConsultaDetalleMora): void {
    let inicio = 0;
    this.segmentos = (Object.keys(this.nombresEstado) as EstadoPrincipalMora[]).map(estado => {
      const cantidad = datos.distribucion[estado];
      const porcentaje = datos.totalDistribucion ? cantidad * 100 / datos.totalDistribucion : 0;
      const segmento = { estado, cantidad, porcentaje, inicio };
      inicio += porcentaje;
      return segmento;
    });
  }

  buscarArchivo(): void {
    const q = this.consultaArchivo.trim();
    if (q.length < 2) return;
    this.archivoSub?.unsubscribe();
    this.errorArchivo = '';
    this.cargandoArchivo = true;
    this.resultadosArchivo = null;
    this.archivoSub = this.api.buscarArchivo(q).subscribe({
      next: empresas => { this.resultadosArchivo = empresas; this.cargandoArchivo = false; },
      error: () => { this.errorArchivo = 'No se pudo consultar el archivo.'; this.cargandoArchivo = false; }
    });
  }

  abrirArchivo(id: number): void {
    this.archivoSub?.unsubscribe();
    this.errorArchivo = '';
    this.cargandoArchivo = true;
    this.archivoSub = this.api.empresa(id).subscribe({
      next: empresa => { this.cargandoArchivo = false; this.abrirEmpresa(empresa, 'historico'); },
      error: () => { this.errorArchivo = 'No se pudo abrir el histórico de la empresa.'; this.cargandoArchivo = false; }
    });
  }

  menuAccionAbiertoId: number | null = null;

  @HostListener('document:click')
  alHacerClickFuera(): void {
    this.menuAccionAbiertoId = null;
  }

  alternarMenuAccion(empresaId: number, evento: Event): void {
    evento.stopPropagation();
    this.menuAccionAbiertoId = this.menuAccionAbiertoId === empresaId ? null : empresaId;
  }

  cerrarMenuAccion(): void {
    this.menuAccionAbiertoId = null;
  }

  abrirEmpresa(e: EmpresaMora, vista: VistaEmpresaMora = 'resumen'): void {
    this.cerrarMenuAccion();
    this.vistaEmpresa = vista;
    this.empresaDetalle = e;
  }
  volver(): void { this.empresaDetalle = null; this.cargar(); }
  trackEmpresa(_: number, e: EmpresaMora): number { return e.empresaId; }

  puedeNotificar(e: EmpresaMora): boolean {
    return !e.etapas.includes('PLAN_DE_PAGOS') && e.detallePeriodos.some(p =>
      !p.congelado && !p.notificacionRestringida && (p.total ?? 0) > 0 && ['MORA_INICIAL', 'NOTA_DE_AVISO', 'NOTA_DE_CARGO'].includes(p.etapa));
  }

  nombreCanal(canal: CanalNotificacion): string { return NOMBRES_CANAL[canal] || canal; }

  abrirNotificacion(e: EmpresaMora, etapa?: EtapaNotificable): void {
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
    this.descargandoPdf = false;

    this.modalSub = forkJoin({
      vista: this.api.vistaPrevia(e.empresaId, etapa),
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

  private envioEnModal = false;

  cerrarNotificacion(): void {
    const refrescar = this.envioEnModal;
    this.envioEnModal = false;
    this.modalSub?.unsubscribe();
    this.empresaModal = null;
    this.vistaPrevia = null;
    this.historial = [];
    this.whatsappUrlDemo = null;
    if (refrescar) this.cargar();
  }

  descargandoPdf = false;

  alternarCanal(canal: CanalNotificacion): void {
    if (this.canalesSeleccionados.has(canal)) this.canalesSeleccionados.delete(canal);
    else this.canalesSeleccionados.add(canal);
  }

  enviarNotificacion(): void {
    if (!this.empresaModal || this.enviandoManual || !this.vistaPrevia?.notificable) return;
    const etapa = this.vistaPrevia.etapas.find(e => e === this.vistaPrevia?.etapaAccion);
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

    this.api.notificarEmpresa(empresaId, canales, this.forzarReenvio, etapa).pipe(takeUntil(this.destruir)).subscribe({
      next: res => {
        this.enviandoManual = false;
        this.whatsappUrlDemo = res.whatsappUrl;
        const omitidas = res.resultados.filter(r => r.resultado === 'OMITIDA_DUPLICADO').length;
        const enviadas = res.resultados.filter(r => ['ENVIADO', 'SIMULADO'].includes(r.resultado)).length;
        if (omitidas && !enviadas) {
          this.avisoModal = 'La empresa ya fue notificada en esta etapa. Active "Forzar reenvío" si desea volver a enviar.';
        } else {
          this.avisoModal = `Notificación procesada (${enviadas} canal(es)).${omitidas ? ` ${omitidas} omitida(s) por duplicado.` : ''}`;
          if (enviadas > 0) this.envioEnModal = true;
        }
        this.api.historialNotificaciones(empresaId).pipe(takeUntil(this.destruir)).subscribe({
          next: h => { this.historial = h; }
        });
        this.cargar();
      },
      error: (err) => {
        this.enviandoManual = false;
        this.errorModal = err?.error?.error?.message || err?.error?.message || 'No se pudo enviar la notificación.';
      }
    });
  }

  descargarPdfNotaAviso(): void {
    if (!this.empresaModal || this.descargandoPdf) return;
    const emp = this.empresaModal;
    const etapa: EtapaNotificable = this.vistaPrevia?.etapaAccion === 'NOTA_DE_CARGO' ? 'NOTA_DE_CARGO' : 'NOTA_DE_AVISO';
    const prefijo = etapa === 'NOTA_DE_CARGO' ? 'Nota_de_Cargo' : 'Nota_de_Aviso';
    this.descargandoPdf = true;
    this.errorModal = '';
    this.api.descargarNotaAvisoPdf(emp.empresaId, etapa).pipe(takeUntil(this.destruir)).subscribe({
      next: blob => {
        this.descargandoPdf = false;
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `${prefijo}_${(emp.numeroPatronal || emp.empresaId).toString().replace(/[^0-9A-Za-z_-]/g, '_')}.pdf`;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      },
      error: (err) => {
        this.descargandoPdf = false;
        this.errorModal = err?.error?.error?.message || err?.error?.message || `No se pudo generar el PDF de la ${etapa === 'NOTA_DE_CARGO' ? 'Nota de Cargo' : 'Nota de Aviso'}.`;
      }
    });
  }
}
