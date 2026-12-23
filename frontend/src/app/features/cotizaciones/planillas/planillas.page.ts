import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Component, ElementRef, inject, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { firstValueFrom, interval, Subject, Subscription, timer } from 'rxjs';
import { debounceTime, switchMap, takeUntil } from 'rxjs/operators';
import { alertCircleOutline, checkmarkCircleOutline, chevronDownOutline, closeCircleOutline, eyeOutline, informationCircleOutline, listOutline, timeOutline, trashOutline } from 'ionicons/icons';
import { GestionPlanillasService, VersionRechazadaGestion } from './gestion-planillas.service';
import { tiposPdf } from './documentos-portal';
import { DocumentoRegistrado, DocumentosEmitidosService } from '../../../core/services/documentos-emitidos.service';
import { RevisionOperacionComponent, VistaDocumentoOperacion } from './revision-operacion.component';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { AccionDocumento, ArchivoGestion, DeclaracionGestion, EmpresaGestion, EstadoDeclaracion, EstadoDocumento, HistorialExpediente, PagoGestion, ReciboGestion, RequisitoGestion, TipoRequisito, VerificacionGestion } from './gestion-planillas.model';

interface RevisionDocumento {
  observaciones: string;
  motivo: string;
  rechazando: boolean;
  intentoAceptar: boolean;
  error: string;
  archivoId: string | null;
  pago: PagoGestion;
  base?: VerificacionGestion | null;
  comprobacion?: { numero: string; mensaje: string; pendiente: boolean };
}

const ESTADOS_DOCUMENTALES: Record<EstadoDocumento, { etiqueta: string; icono: string }> = {
  EN_REVISION: { etiqueta: 'En revisión', icono: timeOutline },
  ACEPTADO: { etiqueta: 'Aceptado', icono: checkmarkCircleOutline },
  RECHAZADO: { etiqueta: 'Rechazado', icono: closeCircleOutline },
};
const MENSAJE_EXPLICACION = 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.';
const MENSAJE_DOCUMENTOS_PENDIENTES = 'Existen documentos pendientes de revisión. Debe aceptar o rechazar individualmente todos los documentos antes de continuar';

@Component({ standalone: false, selector: 'app-planillas', templateUrl: './planillas.page.html', styleUrls: ['./planillas.page.scss'] })
export class PlanillasPage implements OnInit, OnDestroy {
  versionesRechazadas: VersionRechazadaGestion[] = [];
  cargandoRechazadas = false;
  rechazadasConsultadas = false;
  errorRechazadas = '';
  filtrosRechazadas: { q: string; periodo: string; tipoEmpleador: '' | 'PUBLICO' | 'PRIVADO' } = { q: '', periodo: '', tipoEmpleador: '' };
  listadoRechazadas: { registros: VersionRechazadaGestion[]; total: number; pagina: number; paginas: number } | null = null;
  cargandoListadoRechazadas = false;
  errorListadoRechazadas = '';
  cargarRechazadas(): void {
    if (!this.declaracion || typeof this.api.rechazadas !== 'function') return;
    const id = this.declaracion.id;
    this.cargandoRechazadas = true;
    this.versionesRechazadas = []; this.errorRechazadas = '';
    this.api.rechazadas(this.declaracion.id).pipe(takeUntil(this.destruir)).subscribe({
      next: filas => {
        if (this.declaracion?.id === id) {
          this.cargandoRechazadas = false;
          this.rechazadasConsultadas = true;
          this.versionesRechazadas = filas;
        }
      },
      error: () => {
        if (this.declaracion?.id === id) {
          this.cargandoRechazadas = false;
          this.rechazadasConsultadas = true;
          this.errorRechazadas = 'No se pudo recuperar el historial de declaraciones rechazadas.';
        }
      },
    });
  }
  buscarListadoRechazadas(pagina = 1): void {
    if (typeof this.api.listarRechazadas !== 'function') return;
    this.cargandoListadoRechazadas = true;
    this.errorListadoRechazadas = '';
    this.api.listarRechazadas({ ...this.filtrosRechazadas, pagina }).pipe(takeUntil(this.destruir)).subscribe({
      next: res => {
        this.cargandoListadoRechazadas = false;
        this.listadoRechazadas = res;
      },
      error: () => {
        this.cargandoListadoRechazadas = false;
        this.errorListadoRechazadas = 'No se pudo consultar el historial institucional de declaraciones rechazadas.';
      },
    });
  }
  limpiarFiltrosRechazadas(): void {
    this.filtrosRechazadas = { q: '', periodo: '', tipoEmpleador: '' };
    this.buscarListadoRechazadas(1);
  }
  etiquetaEstadoExpediente(estado?: string): string {
    return (estado && (this.estadosExpediente as Record<string, string>)[estado]) || estado || '';
  }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tiempoReal = inject(TiempoRealPlanillasService);
  conectado = false;
  actualizacionPendiente = false;
  sugerenciasAbiertas = false;
  indiceEmpresa = -1;
  readonly estadosDocumentales = ESTADOS_DOCUMENTALES;
  readonly iconosDocumento = { vistaPrevia: eyeOutline, eliminar: trashOutline };
  readonly iconosHistorial = {
    informativo: informationCircleOutline, aceptado: checkmarkCircleOutline, rechazado: closeCircleOutline,
    excepcional: alertCircleOutline, general: listOutline, historial: timeOutline, desplegar: chevronDownOutline,
  };
  readonly estadosExpediente: Record<EstadoDeclaracion, string> = {
    BORRADOR: 'En preparación', PRESENTADA: 'Presentada', OBSERVADA: 'Observada',
    PENDIENTE: 'Pendiente de aprobación', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada',
  };
  readonly desplegados = new Set<string>();
  private readonly ediciones = new Map<string, RevisionDocumento>();
  private readonly consultasComprobante = new Map<string, Subscription>();
  justificacion = '';
  errorDesactivacion = '';
  @ViewChild('explicacionExcepcional') private campoExplicacion?: ElementRef<HTMLTextAreaElement>;
  private enfoqueAlCerrarDecision: 'explicacion' | 'documentos' | null = null;
  resaltarPendientes = false;
  readonly mensajeDocumentosPendientes = MENSAJE_DOCUMENTOS_PENDIENTES;
  private readonly api = inject(GestionPlanillasService);
  private readonly emisionDocumental = inject(DocumentosEmitidosService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly zona = inject(NgZone);
  private readonly destruir = new Subject<void>();
  private readonly busquedaEmpresas = new Subject<void>();
  private consulta?: Subscription;
  private consultaEmpresas?: Subscription;
  private consultaHistorial?: Subscription;
  vista: 'seguimiento' | 'revision' | 'historial' | 'rechazadas' = 'seguimiento';
  operacionId: string | null = null;
  contextoRevision: { id: number; nombre: string } | null = null;
  selectorAbierto = true;
  @ViewChild(RevisionOperacionComponent) private revisionOperacion?: RevisionOperacionComponent;
  origen: 'seguimiento' | 'historial' | 'rechazadas' = 'seguimiento';
  codigo = '';
  declaracion: DeclaracionGestion | null = null;
  empresas: EmpresaGestion[] = [];
  empresa: EmpresaGestion | null = null;
  textoEmpresa = '';
  cargandoEmpresas = false;
  errorEmpresas = '';
  recibiendo = false;
  puedeRevisar = false;
  cargando = false;
  guardando = false;
  sincronizando = false;
  error = '';
  mensaje = '';
  actualizacion = 0;
  private desfaseReloj = 0;
  pago: PagoGestion = this.nuevoPago();
  confirmacion: 'APROBADA' | 'RECHAZADA' | 'OBSERVADA' | null = null;
  motivo = '';
  confirmarRevision = false;
  claveOperacion = '';
  historialExpediente: HistorialExpediente | null = null;
  historialAbierto = false;
  cargandoHistorial = false;
  errorHistorial = false;
  private paginaSolicitada = 1;
  vistasRecibos: { titulo: string; url: string }[] = [];
  reciboActivo = 0;
  urlRecibo: SafeResourceUrl | null = null;
  cargandoRecibos = false;
  private revisionVista: string | null = null;
  private confirmacionVista: string | null = null;
  private consultaRecibos?: Subscription;
  visor: { url: string; segura: SafeResourceUrl; seguraImagen: SafeUrl; nombre: string; mime: string; generadoLocalmente: boolean } | null = null;
  documentosRelacionados: DocumentoRegistrado[] = [];
  errorRegistroDocumental = '';
  visorCargando = false;
  private visorSecuencia = 0;
  private destruido = false;

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntil(this.destruir)).subscribe(params => {
      const operacion = params.get('operacion');
      if (operacion && /^[a-f0-9-]{36}$/i.test(operacion)) {
        this.vista = 'revision';
        this.operacionId = operacion;
        return;
      }
      const id = params.get('declaracion');
      if (id && /^[a-f0-9-]{36}$/i.test(id)) this.abrir(id, 'historial');
    });
    this.zona.runOutsideAngular(() => interval(1000).pipe(takeUntil(this.destruir)).subscribe(() => {
      const hoy = this.fechaHoyBolivia();
      const actualizar = this.documentosEditables().filter(({ r, v }) => r.tipo === 'PAGO' && !this.pagoRegistrado(r, v) && this.edicion(r, v).pago.fechaPresencial !== hoy);
      if (actualizar.length || (!this.declaracion?.pagoVerificado && this.pago.fechaPresencial !== hoy)) this.zona.run(() => {
        if (!this.declaracion?.pagoVerificado) this.pago.fechaPresencial = hoy;
        actualizar.forEach(({ r, v }) => { this.edicion(r, v).pago.fechaPresencial = hoy; });
      });
    }));
    this.api.sesion().pipe(takeUntil(this.destruir)).subscribe({ next: s => { this.puedeRevisar = s.puedeRevisar; }, error: e => this.mostrarError(e) });
    this.busquedaEmpresas.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargarEmpresas());
    this.tiempoReal.observar().pipe(takeUntil(this.destruir)).subscribe(e => {
      this.conectado = e.conectado;
      if (!e.cambio) return;
      this.actualizacion++;
      if (this.operacionId) return;
      const d = this.declaracion;
      if (!d || this.cargando) return;
      if (this.guardando) return;
      this.consulta?.unsubscribe();
      this.consulta = this.api.detalle(d.id).subscribe({ next: nuevo => {
        if (this.declaracion?.id !== d.id) return;
        if (nuevo.revision === this.declaracion.revision && nuevo.estado === this.declaracion.estado &&
            nuevo.permisos.revisar === d.permisos.revisar && nuevo.operacionAbiertaId === d.operacionAbiertaId &&
            nuevo.bloqueo?.anterior.periodo === d.bloqueo?.anterior.periodo && nuevo.bloqueo?.cantidad === d.bloqueo?.cantidad) {
          // La rectificación del Portal se registra en el expediente anterior sin modificar su revisión.
          if (this.historialAbierto && !this.cargandoHistorial && (nuevo.estado === 'RECHAZADA' || this.errorHistorial)) {
            this.cargarHistorial(this.paginaSolicitada);
          }
          return;
        }
        if (this.guardando || this.confirmacion || this.cambiosSinGuardar) {
          this.actualizacionPendiente = true;
          this.actualizarHistorial(nuevo);
          return;
        }
        this.recibir(nuevo);
      }, error: e => this.mostrarError(e) });
    });
  }
  ngOnDestroy() { this.destruido = true; this.consulta?.unsubscribe(); this.consultaEmpresas?.unsubscribe(); this.limpiarVistaRecibos(); this.destruir.next(); this.destruir.complete(); this.cerrarVisor(); }
  cambiarVista(vista: 'seguimiento' | 'revision' | 'historial' | 'rechazadas') {
    if (vista === this.vista || this.guardando || this.confirmacion || this.revisionOperacion?.guardando) return;
    if (this.operacionId && !this.salirOperacion()) return;
    this.vista = vista;
    if (vista === 'seguimiento') requestAnimationFrame(() => document.getElementById('titulo-seguimiento-planillas')?.focus());
    if (vista === 'rechazadas' && !this.listadoRechazadas && !this.cargandoListadoRechazadas) this.buscarListadoRechazadas(1);
  }
  salirOperacion() {
    if (this.revisionOperacion?.guardando) return false;
    if (this.operacionId) {
      if (this.revisionOperacion?.hayBorradores && !window.confirm('¿Salir de la revisión? Los cambios que aún no guardó se perderán.')) return false;
      this.operacionId = null;
      this.error = '';
      this.cerrarVisor();
      void this.router.navigate([], { relativeTo: this.route, queryParams: { operacion: null, declaracion: null }, queryParamsHandling: 'merge', replaceUrl: true });
      if (this.declaracion) this.cargar(this.declaracion.id);
      else this.limpiarEdiciones();
    }
    return true;
  }
  abrirOperacion(id: string, origen?: 'seguimiento') {
    this.consulta?.unsubscribe();
    this.cerrarVisor();
    this.error = '';
    if (origen) {
      this.origen = origen;
      this.actualizacion++;
    }
    this.vista = 'revision';
    this.operacionId = id;
    this.enfocarBusqueda();
    void this.router.navigate([], { relativeTo: this.route, queryParams: { operacion: id, declaracion: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  iniciarIndividual(d: DeclaracionGestion) {
    if (this.guardando) return;
    if (d.operacionAbiertaId) { this.abrirOperacion(d.operacionAbiertaId); return; }
    if (d.bloqueo) return;
    this.guardando = true;
    this.api.iniciarOperacion([d.id]).pipe(takeUntil(this.destruir)).subscribe({
      next: op => { this.guardando = false; this.abrirOperacion(op.id); },
      error: e => { this.guardando = false; this.mostrarError(e); },
    });
  }
  abrir(id: string, origen: 'seguimiento' | 'historial' | 'rechazadas') {
    this.origen = origen;
    this.vista = 'revision';
    this.cargar(id);
    this.enfocarBusqueda();
  }
  private enfocarBusqueda() {
    requestAnimationFrame(() => { if (this.vista === 'revision') document.getElementById('titulo-busqueda-declaratoria')?.focus(); });
  }
  seleccionarPeriodos(seguimiento: SeguimientoPlanillasComponent, d: DeclaracionGestion) {
    this.cambiarVista('seguimiento');
    seguimiento.filtrarInstitucion(d.empresaId, d.datos.razonSocial);
  }
  cargar(id?: string) {
    if (this.guardando) return;
    this.versionesRechazadas = []; this.errorRechazadas = ''; this.rechazadasConsultadas = false; this.cargandoRechazadas = false;
    if (!id && !this.codigo.trim()) { this.error = 'Introduzca el código COT-01 completo.'; return; }
    this.consulta?.unsubscribe(); this.cerrarVisor(); this.error = ''; this.mensaje = ''; this.cargando = true; this.declaracion = null;
    this.cerrarHistorial(); this.historialExpediente = null;
    this.confirmacion = null; this.motivo = ''; this.limpiarEdiciones(); this.desplegados.clear(); this.justificacion = '';
    this.errorDesactivacion = ''; this.enfoqueAlCerrarDecision = null; this.resaltarPendientes = false;
    this.consulta = (id ? this.api.detalle(id) : this.api.buscar(this.codigo.trim())).subscribe({
      next: d => { this.recibir(d); this.selectorAbierto = false; this.cargando = false; },
      error: e => { this.mostrarError(e); this.cargando = false; },
    });
  }
  private recibir(d: DeclaracionGestion, conservar = false, excluir?: string) {
    const anterior = this.declaracion;
    if (anterior?.id !== d.id || (this.revisionVista && this.revisionVista !== d.revisionRecibos)) {
      this.limpiarVistaRecibos();
    }
    const borradores = conservar ? new Map<string, RevisionDocumento>(this.documentosEditables().filter(({ r, v }) => this.hayCambios(r, v))
      .map(({ r, v }) => [this.clave(r, v), this.edicion(r, v)])) : new Map<string, RevisionDocumento>();
    this.limpiarEdiciones();
    this.declaracion = d; this.codigo = d.codigo || ''; this.actualizacionPendiente = false; this.errorDesactivacion = '';
    if (this.contextoRevision?.id !== d.empresaId) this.contextoRevision = { id: d.empresaId, nombre: d.datos.razonSocial };
    if (!conservar) this.justificacion = d.justificacionExcepcional || '';
    const fechaServidor = Date.parse(d.parametrosPago?.fechaServidor || '');
    this.desfaseReloj = Number.isFinite(fechaServidor) ? fechaServidor - Date.now() : 0;
    this.pago = { ...this.nuevoPago(), ...this.pagoPrincipalRegistrado };
    for (const { r, v } of this.documentosEditables()) {
      const clave = this.clave(r, v);
      const borrador = borradores.get(clave);
      if (!borrador || clave === excluir) continue;
      this.ediciones.set(clave, borrador);
      if (!v && r.tipo === 'PAGO') this.pago = borrador.pago;
      if (this.esComprobante(r) && borrador.pago.comprobante.trim()) this.validarComprobante(r, v);
    }
    this.actualizarHistorial(d);
    if (d.requiereRecibosInstitucionales && d.revisionRecibos && this.aprobarBaseHabilitado && !this.vistasRecibos.length && !this.cargandoRecibos) {
      this.previsualizarRecibos();
    }
  }
  private limpiarEdiciones() {
    this.consultasComprobante.forEach(consulta => consulta.unsubscribe());
    this.consultasComprobante.clear();
    this.ediciones.clear();
  }
  private fechaHoyBolivia() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date(Date.now() + this.desfaseReloj)); }
  private nuevoPago(): PagoGestion { return { banco: this.declaracion?.parametrosPago?.banco || 'Banco Unión S.A.', comprobante: '', fechaPago: '', fechaPresencial: this.fechaHoyBolivia(), monto: '' }; }
  get editable() { return this.declaracion?.estado === 'PENDIENTE' && this.declaracion.permisos.revisar && !this.guardando; }
  get cambiosSinGuardar() {
    return !!this.declaracion && (this.justificacion.trim() !== (this.declaracion.justificacionExcepcional?.trim() || '') ||
      this.documentosEditables().some(({ r, v }) => this.hayCambios(r, v))
      || (['comprobante', 'fechaPago', 'monto'] as const).some(k => this.pago[k] !== (this.pagoPrincipalRegistrado?.[k] || '')));
  }
  get pagoCompleto(): boolean {
    const monto = Number(this.declaracion?.montoAcreditado ?? this.declaracion?.pagoVerificado?.monto);
    return monto > 0 && monto === Number(this.declaracion?.total);
  }
  get explicacionValida() { return !!this.justificacion.trim(); }
  get explicacionPendiente() {
    return !!this.declaracion?.excepcional && (!this.explicacionValida || this.justificacion.trim() !== this.declaracion.justificacionExcepcional?.trim());
  }
  get errorExplicacion() { return this.explicacionPendiente ? MENSAJE_EXPLICACION : ''; }
  get pendientesDocumentales() { return this.documentosEditables().some(({ r, v }) => this.estadoVisible(r, v) === 'EN_REVISION'); }
  get orientarCierre() { return this.editable && (this.explicacionPendiente || this.pendientesDocumentales); }
  get impedimentosAprobacion() {
    return (this.declaracion?.impedimentos || []).filter(texto => texto !== MENSAJE_DOCUMENTOS_PENDIENTES && texto !== MENSAJE_EXPLICACION);
  }
  get cierreHabilitado() {
    return this.editable && !this.duplicidadLocal && !this.explicacionPendiente && !this.pendientesDocumentales &&
      !this.declaracion?.impedimentosCierre?.length;
  }
  get aprobarBaseHabilitado() { return this.cierreHabilitado && this.pagoCompleto && !this.cambiosSinGuardar && this.declaracion?.impedimentos.length === 0; }
  get aprobarHabilitado() { return this.aprobarBaseHabilitado; }
  private limpiarVistaRecibos(): void {
    this.consultaRecibos?.unsubscribe();
    this.vistasRecibos.forEach(v => URL.revokeObjectURL(v.url));
    this.vistasRecibos = [];
    this.urlRecibo = null;
    this.revisionVista = null;
    this.confirmacionVista = null;
    this.cargandoRecibos = false;
  }
  seleccionarRecibo(indice: number): void {
    const vista = this.vistasRecibos[indice];
    if (!vista) return;
    this.reciboActivo = indice;
    this.urlRecibo = this.sanitizer.bypassSecurityTrustResourceUrl(vista.url + '#toolbar=0&view=FitH');
  }
  previsualizarRecibos(): void {
    const d = this.declaracion;
    if (!d || !d.requiereRecibosInstitucionales || !this.aprobarBaseHabilitado || this.cargandoRecibos) return;
    this.limpiarVistaRecibos();
    this.cargandoRecibos = true;
    this.error = '';
    this.consultaRecibos = this.api.vistaRecibosIndividual(d).pipe(takeUntil(this.destruir)).subscribe({
      next: vista => {
        this.cargandoRecibos = false;
        if (this.declaracion?.id !== d.id || this.declaracion.revisionRecibos !== vista.revision) return;
        this.revisionVista = vista.revision;
        this.confirmacionVista = vista.confirmacion;
        this.vistasRecibos = vista.archivos.map(a => {
          const bytes = Uint8Array.from(atob(a.pdf), c => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
          return { titulo: a.titulo, url };
        });
        this.seleccionarRecibo(Math.min(this.reciboActivo, this.vistasRecibos.length - 1));
      },
      error: e => { this.cargandoRecibos = false; this.mostrarError(e); },
    });
  }
  async abrirReciboInstitucional(uuid: string, titulo: string, declaracionId = this.declaracion?.id, operacionId?: string): Promise<void> {
    if (this.visorCargando) return;
    if (!operacionId && !declaracionId) return;
    await this.previsualizar(async () => ({
      blob: await firstValueFrom(operacionId ? this.api.reciboInstitucional(operacionId, uuid) : this.api.reciboInstitucionalIndividual(declaracionId!, uuid)),
      nombre: `${titulo}.pdf`,
      mimeSugerido: 'application/pdf',
    }));
  }
  descargarReciboInstitucional(uuid: string, tipo: string): void {
    const d = this.declaracion;
    if (!d) return;
    this.api.reciboInstitucionalIndividual(d.id, uuid).pipe(takeUntil(this.destruir)).subscribe({
      next: pdf => {
        const url = URL.createObjectURL(pdf);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = tipo.toLowerCase() + '.pdf';
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: e => this.mostrarError(e),
    });
  }
  clave(r: RequisitoGestion, v?: VerificacionGestion, expediente?: DeclaracionGestion, instancia = v?.instancia || 'principal') {
    return `${expediente ? expediente.id + ':' : ''}${r.tipo}-${instancia}`;
  }
  seguirRequisito(_: number, r: RequisitoGestion) { return r.tipo; }
  seguirDocumento(_: number, v: VerificacionGestion) { return v.instancia; }
  alternarDocumento(e: Event, clave: string) {
    if ((e.currentTarget as HTMLDetailsElement).open) this.desplegados.add(clave);
    else this.desplegados.delete(clave);
  }
  private documentosEditables(d = this.declaracion) {
    const documentos: { r: RequisitoGestion; v?: VerificacionGestion }[] = [];
    for (const r of d?.requisitos || []) {
      if (r.aplica) documentos.push({ r });
      for (const v of r.adicionales || []) documentos.push({ r, v });
    }
    return documentos;
  }
  private estado(v: VerificacionGestion | null | undefined): EstadoDocumento {
    if (v?.inconsistencia && v.faltante) return 'EN_REVISION';
    if (v?.inconsistencia || v?.faltante) return !v.verificado && v.observaciones?.trim() ? 'RECHAZADO' : 'EN_REVISION';
    return v?.verificado ? 'ACEPTADO' : 'EN_REVISION';
  }
  private get pagoPrincipalRegistrado() {
    return this.declaracion?.pagoVerificado || this.declaracion?.requisitos.find(r => r.tipo === 'PAGO')?.verificacion?.pago;
  }
  private pagoRegistrado(r: RequisitoGestion, v?: VerificacionGestion) {
    return !v && r.tipo === 'PAGO' ? this.pagoPrincipalRegistrado : (v || r.verificacion)?.pago;
  }
  edicion(r: RequisitoGestion, v?: VerificacionGestion, expediente?: DeclaracionGestion): RevisionDocumento {
    const clave = this.clave(r, v, expediente);
    const revision = v || r.verificacion;
    let edicion = this.ediciones.get(clave);
    if (!edicion || (expediente && edicion.base !== revision && !this.edicionModificada(edicion, edicion.base, edicion.base?.pago))) {
      const registrado = this.pagoRegistrado(r, v);
      edicion = { observaciones: this.observacionRegistrada(revision), motivo: this.motivoRegistrado(revision),
        rechazando: false, intentoAceptar: false, error: '', archivoId: revision?.archivoId || null, base: revision,
        pago: !v && r.tipo === 'PAGO' ? this.pago : { ...this.nuevoPago(), ...registrado } };
      this.ediciones.set(clave, edicion);
    }
    return edicion;
  }
  motivoRegistrado(v: VerificacionGestion | null | undefined) {
    return (v?.inconsistencia || v?.faltante) ? v.observaciones || '' : '';
  }
  private observacionRegistrada(v: VerificacionGestion | null | undefined) {
    return (v?.inconsistencia || v?.faltante) ? '' : v?.observaciones || '';
  }
  private hayCambios(r: RequisitoGestion, v?: VerificacionGestion, expediente?: DeclaracionGestion) {
    const e = this.ediciones.get(this.clave(r, v, expediente));
    if (!e) return false;
    return expediente ? this.edicionModificada(e, e.base, e.base?.pago) : this.edicionModificada(e, v || r.verificacion, this.pagoRegistrado(r, v));
  }
  private edicionModificada(e: RevisionDocumento, revision: VerificacionGestion | null | undefined, pago: Partial<PagoGestion> | null | undefined) {
    return e.rechazando || e.observaciones !== this.observacionRegistrada(revision) || e.archivoId !== (revision?.archivoId || null)
      || (['comprobante', 'fechaPago', 'monto'] as const).some(k => e.pago[k] !== (pago?.[k] || ''));
  }
  private adicionalConDatos(r: RequisitoGestion, v: VerificacionGestion, expediente?: DeclaracionGestion) {
    const e = this.edicion(r, v, expediente);
    return Boolean(v.verificado || v.inconsistencia || v.faltante || v.presentado || v.observaciones?.trim() || v.archivoId || v.pago ||
      e.observaciones.trim() || (e.rechazando && e.motivo.trim()) || e.archivoId ||
        e.pago.comprobante.trim() || e.pago.fechaPago || e.pago.monto.trim());
  }
  estadoVisible(r: RequisitoGestion, v?: VerificacionGestion, expediente?: DeclaracionGestion) {
    return this.hayCambios(r, v, expediente) ? 'EN_REVISION' : this.estado(v || r.verificacion);
  }
  readonly estadoOperacionDocumento = (r: RequisitoGestion, v: VerificacionGestion | undefined, d: DeclaracionGestion) => this.estadoVisible(r, v, d);
  readonly cambiosOperacionDocumento = (periodos: DeclaracionGestion[]) =>
    periodos.some(d => this.documentosEditables(d).some(({ r, v }) => this.hayCambios(r, v, d)));
  puedeEditarDocumento(expediente?: DeclaracionGestion) {
    return expediente ? !!this.revisionOperacion?.editable && expediente.estado === 'PENDIENTE' && expediente.permisos.revisar : this.editable;
  }
  cambioOperacion() {
    const periodos = this.revisionOperacion?.operacion?.periodos || [];
    const claves = new Set<string>();
    for (const d of periodos) this.documentosEditables(d).forEach(({ r, v }) => claves.add(this.clave(r, v, d)));
    for (const clave of this.ediciones.keys()) {
      if (!clave.includes(':') || claves.has(clave)) continue;
      this.ediciones.delete(clave);
      this.consultasComprobante.get(clave)?.unsubscribe();
      this.consultasComprobante.delete(clave);
    }
    this.actualizacion++;
  }
  get progresoDocumental() {
    const documentos = this.documentosEditables();
    const progreso = { total: documentos.length, adicionales: 0, pendientes: 0, aceptados: 0, rechazados: 0, revisados: 0, porcentaje: 0 };
    for (const { r, v } of documentos) {
      if (v) progreso.adicionales++;
      const estado = this.estadoVisible(r, v);
      if (estado === 'ACEPTADO') progreso.aceptados++;
      else if (estado === 'RECHAZADO') progreso.rechazados++;
      else progreso.pendientes++;
    }
    progreso.revisados = progreso.aceptados + progreso.rechazados;
    if (progreso.total) progreso.porcentaje = Math.floor(progreso.revisados * 100 / progreso.total);
    return progreso;
  }
  get etiquetaRevisionAbierta() {
    const p = this.progresoDocumental;
    return p.revisados > 0
      ? `Continuar revisión documental (${p.porcentaje}%)`
      : 'Iniciar revisión documental';
  }
  esComprobante(r: RequisitoGestion) { return r.tipo === 'PAGO' || r.tipo === 'PAGO_GESTORA'; }
  private normalizar(numero: string) { return numero.trim().replace(/[a-z]/g, letra => letra.toUpperCase()); }
  private repetidos(expediente?: DeclaracionGestion) {
    const usados = new Set<string>(), repetidos = new Set<string>();
    const registrar = (valor: string) => {
      const numero = this.normalizar(valor);
      if (numero && usados.has(numero)) repetidos.add(numero);
      if (numero) usados.add(numero);
    };
    const periodos = expediente ? this.revisionOperacion?.operacion?.periodos || [expediente] : [this.declaracion];
    for (const d of periodos) {
      for (const { r, v } of this.documentosEditables(d)) {
        if (this.esComprobante(r)) registrar(this.edicion(r, v, expediente ? d || undefined : undefined).pago.comprobante);
      }
    }
    if (expediente) this.revisionOperacion?.numerosConciliacion().forEach(registrar);
    return repetidos;
  }
  get duplicidadLocal() { return this.repetidos().size > 0; }
  numeroRepetido(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    return this.repetidos(d).has(this.normalizar(this.edicion(r, v, d).pago.comprobante));
  }
  errorComprobante(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const e = this.edicion(r, v, d);
    if (this.numeroRepetido(r, v, d)) {
      return 'El número de transferencia bancaria ingresado ya se encuentra registrado en esta revisión documental. No está permitido utilizar un mismo comprobante de pago más de una vez.';
    }
    return e.comprobacion?.mensaje || (e.intentoAceptar && !e.pago.comprobante.trim() ? 'Indique el número de comprobante.' : '');
  }
  validarComprobante(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const id = (d || this.declaracion)?.id;
    const clave = this.clave(r, v, d), edicion = this.edicion(r, v, d), numero = edicion.pago.comprobante.trim();
    this.consultasComprobante.get(clave)?.unsubscribe();
    edicion.comprobacion = undefined;
    if (!id || !numero || numero === this.pagoRegistrado(r, v)?.comprobante) return;
    edicion.comprobacion = { numero, pendiente: true, mensaje: '' };
    const instancia = v?.instancia || 'principal', operacion = d && this.operacionId;
    const consulta = timer(350).pipe(switchMap(() => operacion ? this.api.comprobar(id, r.tipo, instancia, numero, operacion)
      : this.api.comprobar(id, r.tipo, instancia, numero)), takeUntil(this.destruir))
      .subscribe({ next: resultado => { edicion.comprobacion = { numero, pendiente: false, mensaje: resultado.disponible ? '' :
        [resultado.mensaje, resultado.referencia && `Referencia: ${resultado.referencia}`].filter(Boolean).join(' ') }; },
      error: e => { edicion.comprobacion = { numero, pendiente: false, mensaje: this.textoError(e) }; } });
    this.consultasComprobante.set(clave, consulta);
  }
  editarNumero(r: RequisitoGestion, v: VerificacionGestion | undefined, numero: string, d?: DeclaracionGestion) {
    this.edicion(r, v, d).pago.comprobante = numero;
    this.validarComprobante(r, v, d);
  }
  errorFechaPago(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const e = this.edicion(r, v, d);
    if (!e.intentoAceptar) return '';
    if (!e.pago.fechaPago) return 'Indique la fecha del depósito.';
    return e.pago.fechaPago > this.fechaHoyBolivia() || e.pago.fechaPago > e.pago.fechaPresencial ?
      'La fecha del depósito debe ser igual o anterior a la de presentación y al día actual.' : '';
  }
  errorMontoPago(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const e = this.edicion(r, v, d);
    if (!e.intentoAceptar) return '';
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(e.pago.monto) || Number(e.pago.monto) <= 0) return 'Indique un importe mayor que cero, con hasta dos decimales.';
    const total = Number(this.declaracion?.total);
    if (this.declaracion?.excepcional) return Number(e.pago.monto) > total ? 'El importe supera el total liquidado.' : '';
    return Number(e.pago.monto) !== total ? 'El importe del comprobante debe coincidir con el total liquidado.' : '';
  }
  aceptarDocumento(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    if (!this.puedeEditarDocumento(d)) return;
    const e = this.edicion(r, v, d);
    e.intentoAceptar = true;
    e.error = '';
    if (this.esComprobante(r) && (e.comprobacion?.pendiente || this.errorComprobante(r, v, d) ||
      (r.tipo === 'PAGO' && (this.errorFechaPago(r, v, d) || this.errorMontoPago(r, v, d))))) return;
    this.verificar(r, v, 'REVISAR', 'ACEPTADO', d);
  }
  abrirRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    if (!this.puedeEditarDocumento(d)) return;
    const e = this.edicion(r, v, d);
    e.rechazando = true;
    e.intentoAceptar = false;
    e.error = '';
    requestAnimationFrame(() => document.getElementById(`motivo-${this.clave(r, v, d)}`)?.focus());
  }
  cancelarRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const e = this.edicion(r, v, d);
    e.rechazando = false;
    e.motivo = this.motivoRegistrado(v || r.verificacion);
    e.error = '';
  }
  confirmarRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const e = this.edicion(r, v, d);
    if (this.puedeEditarDocumento(d) && e.rechazando && e.motivo.trim()) this.verificar(r, v, 'REVISAR', 'RECHAZADO', d);
  }
  verificar(r: RequisitoGestion, v: VerificacionGestion | undefined, accion: AccionDocumento, resultado?: 'ACEPTADO' | 'RECHAZADO', expediente?: DeclaracionGestion) {
    const declaracion = expediente || this.declaracion;
    if (!declaracion || !this.puedeEditarDocumento(expediente)) return;
    const confirmarRetiro = accion === 'RETIRAR' && !!v && this.adicionalConDatos(r, v, expediente);
    if (accion === 'RETIRAR' && (!v?.instancia || v.instancia === 'principal')) return;
    if (confirmarRetiro && !window.confirm('¿Eliminar este documento adicional? Los datos guardados quedarán en el historial y los comprobantes conservarán su reserva.')) return;
    const e = this.edicion(r, v, expediente);
    const revisando = accion === 'REVISAR';
    if (revisando && !resultado) return;
    const instancia = accion === 'AGREGAR' ? crypto.randomUUID() : v?.instancia || 'principal';
    const clave = this.clave(r, v, expediente, instancia);
    const verificado = revisando && resultado === 'ACEPTADO';
    const rechazado = revisando && resultado === 'RECHAZADO';
    if (rechazado && !e.motivo.trim()) return;
    const operacionId = expediente ? this.operacionId : null;
    const peticion = this.api.verificar(declaracion, r.tipo, verificado, rechazado ? e.motivo.trim() : verificado ? e.observaciones : '', rechazado,
      verificado && this.esComprobante(r) ? e.pago : undefined, false,
      { instancia, accion, archivoId: revisando ? e.archivoId : undefined, confirmarRetiro, ...(operacionId && { operacionId }) });
    const mostrarResultado = () => {
      if (accion === 'AGREGAR') this.desplegados.add(clave);
      else {
        this.desplegados.delete(clave);
        const titulo = document.getElementById(`resumen-${clave}`);
        const seccion = titulo?.closest('details');
        if (seccion) seccion.open = false;
        if (accion === 'RETIRAR') document.getElementById(`resumen-${this.clave(r, undefined, expediente)}`)?.focus();
        else titulo?.focus();
      }
    };
    const mostrarError = (eRecibido: unknown) => {
      const error = eRecibido as { error?: { error?: { code?: string } } };
      if (error?.error?.error?.code === 'comprobante_duplicado') e.comprobacion = { numero: e.pago.comprobante, pendiente: false, mensaje: this.textoError(error) };
      else if (revisando) e.error = this.textoError(error);
    };
    if (expediente) {
      this.revisionOperacion?.guardarDocumental(peticion, () => {
        this.ediciones.delete(clave);
        mostrarResultado();
      }, mostrarError);
    } else this.guardar(peticion, d => { this.recibir(d, true, clave); mostrarResultado(); }, mostrarError);
  }
  cambiarExcepcional(excepcional: boolean, input?: Event) {
    const d = this.declaracion;
    if (!d || !this.editable) return;
    if (input) (input.target as HTMLInputElement).checked = !!d.excepcional;
    this.errorDesactivacion = '';
    if (excepcional && d.excepcional && !this.explicacionValida) {
      this.enfocarExplicacion();
      return;
    }
    if (!excepcional && d.requisitos.some(r => r.adicionales?.some(v => this.adicionalConDatos(r, v)))) {
      this.errorDesactivacion = 'Retire individualmente los documentos adicionales con datos antes de volver al flujo ordinario.';
      return;
    }
    const requiereConfirmacion = !excepcional && (!!d.justificacionExcepcional || !!this.justificacion.trim() || d.requisitos.some(r => r.adicionales?.length));
    if (requiereConfirmacion && !window.confirm('¿Volver al flujo ordinario? Se archivarán la explicación guardada y los registros adicionales vacíos. Los cambios sin guardar de la explicación se descartarán.')) return;
    this.guardar(this.api.casoExcepcional(d, excepcional, excepcional ? this.justificacion.trim() : '', requiereConfirmacion), actualizado => {
      this.recibir(actualizado, true);
      this.justificacion = actualizado.justificacionExcepcional || '';
    }, e => {
      if (e.error?.error?.code === 'explicacion_excepcional_requerida') this.enfocarExplicacion();
    });
  }
  alternarExcepcional(evento: Event) {
    this.cambiarExcepcional((evento.target as HTMLInputElement).checked, evento);
  }
  private guardar(peticion: ReturnType<GestionPlanillasService['detalle']>, recibir: (d: DeclaracionGestion) => void,
    alFallar?: (error: { error?: { error?: { code?: string } } }) => void) {
    this.guardando = true; this.error = ''; this.mensaje = '';
    peticion.pipe(takeUntil(this.destruir)).subscribe({ next: d => {
      recibir(d); this.guardando = false; this.actualizacion++; this.mensaje = 'Revisión guardada con usuario y fecha.';
    }, error: e => { this.guardando = false; this.mostrarError(e); alFallar?.(e); } });
  }
  async abrirArchivo(a: ArchivoGestion, d = this.declaracion, operacionId?: string) {
    if (!d) return;
    await this.previsualizar(async () => ({
      blob: await firstValueFrom(operacionId ? this.api.archivo(d.id, a.id, operacionId) : this.api.archivo(d.id, a.id)),
      nombre: a.nombre,
      mimeSugerido: a.mime,
    }));
  }
  archivoVinculado(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    return r.archivos.find(a => a.id === this.edicion(r, v, d).archivoId);
  }
  archivosVinculables(r: RequisitoGestion, v?: VerificacionGestion, d?: DeclaracionGestion) {
    const actual = this.clave(r, v, d);
    const ocupados = new Set([undefined, ...(r.adicionales || [])].filter(otro => this.clave(r, otro, d) !== actual)
      .map(otro => this.edicion(r, otro, d).archivoId));
    return r.archivos.filter(a => !ocupados.has(a.id));
  }
  async abrirDocumentoPortal(r: RequisitoGestion, d = this.declaracion, operacionId?: string) {
    const tipo = tiposPdf[r.tipo];
    if (!d || !tipo || !r.fuenteDisponible) return;
    await this.previsualizar(async () => {
      const respuesta = await firstValueFrom(this.emisionDocumental.ventanilla(d.id, tipo, operacionId));
      return { ...this.emisionDocumental.archivo(respuesta, tipo + '.pdf'), mimeSugerido: 'application/pdf' };
    });
  }
  private cargarDocumentosRelacionados(uuid: string, secuencia: number): void {
    this.documentosRelacionados = [];
    this.errorRegistroDocumental = '';
    this.emisionDocumental.relacionados(uuid).pipe(takeUntil(this.destruir)).subscribe({
      next: respuesta => {
        if (secuencia === this.visorSecuencia) this.documentosRelacionados = respuesta.data;
      },
      error: () => {
        if (secuencia === this.visorSecuencia) this.errorRegistroDocumental = 'No se pudo consultar el registro documental.';
      }
    });
  }
  async abrirDocumentoRegistrado(documento: DocumentoRegistrado): Promise<void> {
    await this.previsualizar(async () => {
      const respuesta = await firstValueFrom(this.emisionDocumental.copia(documento.uuid));
      return { ...this.emisionDocumental.archivo(respuesta, documento.codigo + '.pdf'), mimeSugerido: 'application/pdf' };
    });
  }
  verDocumentoOperacion(v: VistaDocumentoOperacion) {
    if (v.comprobante) {
      const c = v.comprobante;
      void this.previsualizar(async () => ({ blob: await firstValueFrom(this.api.evidenciaOperacion(v.operacionId, c.id)), nombre: c.nombre }));
    } else if (v.archivo) void this.abrirArchivo(v.archivo, v.declaracion, v.operacionId);
  }
  private async previsualizar(cargar: () => Promise<{ blob: Blob; nombre: string; generadoLocalmente?: boolean; uuid?: string; mimeSugerido?: string }>) {
    this.error = ''; this.visorCargando = true;
    const secuencia = ++this.visorSecuencia;
    try {
      const { blob, nombre, generadoLocalmente, uuid, mimeSugerido } = await cargar();
      const mime = await this.resolverMimeVisor(blob, nombre, mimeSugerido);
      if (secuencia === this.visorSecuencia && !this.destruido) {
        this.mostrarVisor(blob, nombre, generadoLocalmente, mime);
        if (uuid) this.cargarDocumentosRelacionados(uuid, this.visorSecuencia);
      }
    } catch (e) {
      if (secuencia !== this.visorSecuencia || this.destruido) return;
      const respuesta = e as { status?: number; error?: unknown } | null | undefined;
      let mensaje = e instanceof Error ? e.message : respuesta?.status === 404 ? 'Documento no disponible para este expediente.' :
        respuesta?.status === 403 ? 'Su sesión no tiene permiso para consultar este documento.' : this.textoError(e);
      if (respuesta?.error instanceof Blob && (respuesta.error.type.includes('json') || respuesta.error.type === '')) {
        try {
          const texto = await respuesta.error.text();
          if (texto.trim().startsWith('{')) {
            const detalle: { error?: { message?: unknown } } = JSON.parse(texto);
            if (typeof detalle?.error?.message === 'string') mensaje = detalle.error.message;
          }
        } catch {
          // Si la respuesta del visor no trae un mensaje legible, usar el de la consulta.
        }
      }
      if (secuencia === this.visorSecuencia && !this.destruido) this.error = mensaje;
    } finally {
      if (secuencia === this.visorSecuencia) this.visorCargando = false;
    }
  }
  async abrirRecibo(complementaria = false, d = this.declaracion) {
    if (d?.decision?.recibo) await this.consultarRecibo(d.id, d.decision.recibo, complementaria);
  }
  async consultarRecibo(id: string, recibo: ReciboGestion, complementaria = false) {
    const numero = complementaria ? recibo.numeroComplementaria : recibo.numero;
    if (!numero || this.visorCargando) return;
    await this.previsualizar(async () => {
      const blob = await firstValueFrom(complementaria ? this.api.complementaria(id) : this.api.recibo(id));
      return { blob, nombre: `${numero}.pdf`, mimeSugerido: 'application/pdf' };
    });
  }
  async descargarReciboExcel(d = this.declaracion) {
    if (d?.decision?.recibo) await this.exportarReciboExcel(d.id, d.decision.recibo);
  }
  async exportarReciboExcel(id: string, recibo: ReciboGestion) {
    this.error = '';
    try {
      const blob = await firstValueFrom(this.api.reciboExcel(id));
      if (this.destruido) return;
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url; enlace.download = `${recibo.numero}.xlsx`; enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { this.mostrarError(e); }
  }
  private async resolverMimeVisor(blob: Blob, nombre: string, mimeSugerido?: string): Promise<string> {
    const normalizar = (tipo?: string) => {
      const base = String(tipo || '').split(';')[0].trim().toLowerCase();
      return base === 'image/jpg' ? 'image/jpeg' : base;
    };
    const compatibles = new Set(['application/pdf', 'image/png', 'image/jpeg']);
    const directo = normalizar(blob.type);
    if (compatibles.has(directo)) return directo;
    if (!directo || directo === 'application/octet-stream') {
      const bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
      if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
      const sugerido = normalizar(mimeSugerido);
      if (compatibles.has(sugerido)) return sugerido;
      const ext = nombre.split('.').pop()?.toLowerCase();
      if (ext === 'pdf') return 'application/pdf';
      if (ext === 'png') return 'image/png';
      if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    }
    throw new Error('Formato no compatible.');
  }
  private mostrarVisor(blob: Blob, nombre: string, generadoLocalmente = false, mimeNormalizado?: string) {
    const mime = mimeNormalizado || blob.type;
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(mime)) throw new Error('Formato no compatible.');
    this.cerrarVisor();
    const contenido = blob.type === mime ? blob : new Blob([blob], { type: mime });
    const url = URL.createObjectURL(contenido);
    // Sólo URLs blob de un archivo autenticado o de nuestro generador oficial.
    this.visor = {
      url,
      segura: this.sanitizer.bypassSecurityTrustResourceUrl(url),
      seguraImagen: this.sanitizer.bypassSecurityTrustUrl(url),
      nombre,
      mime,
      generadoLocalmente,
    };
  }
  cerrarVisor() { this.visorSecuencia++; if (this.visor) URL.revokeObjectURL(this.visor.url); this.visor = null; this.visorCargando = false; this.documentosRelacionados = []; this.errorRegistroDocumental = ''; }
  errorVisor() { this.cerrarVisor(); this.error = 'No se pudo visualizar el archivo. Puede reintentar; su revisión presencial no se ha modificado.'; }
  descargar() { if (!this.visor) return; const a = document.createElement('a'); a.href = this.visor.url; a.download = this.visor.nombre; a.click(); }
  imprimir() { if (this.visor) window.open(this.visor.url, '_blank', 'noopener,noreferrer'); }
  prepararDecision(tipo: 'APROBADA' | 'RECHAZADA' | 'OBSERVADA') {
    if (this.orientarCierre) { this.indicarPendienteCierre(); return; }
    if (!this.cierreHabilitado || (tipo === 'APROBADA' && !this.aprobarHabilitado)) return;
    this.confirmacion = tipo; this.motivo = ''; this.confirmarRevision = false; this.claveOperacion = crypto.randomUUID(); this.error = '';
  }
  confirmar() {
    if (this.confirmacion && this.orientarCierre) { this.indicarPendienteCierre(); return; }
    if (!this.declaracion || !this.confirmacion || !this.confirmarRevision || !this.cierreHabilitado || (this.confirmacion === 'APROBADA' && !this.aprobarHabilitado) || (this.confirmacion !== 'APROBADA' && !this.motivo.trim())) return;
    this.guardando = true; this.error = '';
    const confirmacion = this.confirmacion === 'APROBADA' && this.confirmacionVista && this.revisionVista === this.declaracion.revisionRecibos
      ? this.confirmacionVista
      : undefined;
    const peticion = confirmacion
      ? this.api.decidir(this.declaracion, this.confirmacion, this.motivo.trim(), this.claveOperacion, confirmacion)
      : this.api.decidir(this.declaracion, this.confirmacion, this.motivo.trim(), this.claveOperacion);
    peticion.pipe(takeUntil(this.destruir)).subscribe({ next: d => {
      this.recibir(d); this.guardando = false; this.confirmacion = null; this.actualizacion++;
      this.mensaje = d.avisoRecibo || `Declaración ${d.estado === 'APROBADA' ? 'aprobada' : d.estado === 'OBSERVADA' ? 'observada' : 'rechazada'}. Decisión definitiva registrada.`;
    }, error: e => {
      this.guardando = false; this.mostrarError(e);
      if (e.error?.error?.code === 'explicacion_excepcional_requerida') this.enfocarExplicacion();
      else if (e.error?.error?.code === 'documentos_pendientes') this.enfocarDocumentosPendientes();
      else if (e.status === 409) this.confirmacion = null;
    } });
  }
  private indicarPendienteCierre() {
    if (this.explicacionPendiente) this.enfocarExplicacion();
    else this.enfocarDocumentosPendientes();
  }
  enfocarDocumentosPendientes() {
    this.resaltarPendientes = true;
    if (this.confirmacion) {
      this.enfoqueAlCerrarDecision = 'documentos';
      this.confirmacion = null;
      return;
    }
    const primero = this.documentosEditables().find(({ r, v }) => this.estadoVisible(r, v) === 'EN_REVISION');
    if (primero) {
      const clave = this.clave(primero.r, primero.v);
      this.desplegados.add(clave);
      const titulo = document.getElementById(`resumen-${clave}`);
      const seccion = titulo?.closest('details');
      if (seccion) seccion.open = true;
      titulo?.focus({ preventScroll: true });
      titulo?.scrollIntoView({ block: 'center' });
    }
  }
  private enfocarExplicacion() {
    if (this.confirmacion) {
      this.enfoqueAlCerrarDecision = 'explicacion';
      this.confirmacion = null;
      return;
    }
    const campo = this.campoExplicacion?.nativeElement;
    campo?.focus({ preventScroll: true });
    campo?.scrollIntoView({ block: 'center' });
  }
  alCerrarConfirmacion() {
    this.confirmacion = null;
    const enfoque = this.enfoqueAlCerrarDecision;
    this.enfoqueAlCerrarDecision = null;
    if (enfoque === 'explicacion') this.enfocarExplicacion();
    if (enfoque === 'documentos') this.enfocarDocumentosPendientes();
  }
  buscarEmpresas() {
    this.empresa = null; this.empresas = []; this.indiceEmpresa = -1; this.sugerenciasAbiertas = true;
    this.consultaEmpresas?.unsubscribe(); this.busquedaEmpresas.next();
  }
  cargarEmpresas() {
    this.consultaEmpresas?.unsubscribe(); this.errorEmpresas = '';
    if (this.textoEmpresa.trim().length < 2) { this.empresas = []; this.cargandoEmpresas = false; return; }
    this.cargandoEmpresas = true;
    this.consultaEmpresas = this.api.empresas(this.textoEmpresa).subscribe({ next: empresas => { this.empresas = empresas; this.cargandoEmpresas = false; }, error: e => { this.empresas = []; this.cargandoEmpresas = false; this.errorEmpresas = this.textoError(e); } });
  }
  seleccionarEmpresa(empresa: EmpresaGestion) { this.empresa = empresa; this.textoEmpresa = empresa.razonSocial; this.sugerenciasAbiertas = false; this.indiceEmpresa = -1; }
  limpiarEmpresa() { this.consultaEmpresas?.unsubscribe(); this.empresa = null; this.textoEmpresa = ''; this.empresas = []; this.sugerenciasAbiertas = false; this.indiceEmpresa = -1; }
  teclaEmpresa(e: KeyboardEvent) {
    if (e.key === 'Escape') { this.sugerenciasAbiertas = false; return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); this.sugerenciasAbiertas = true;
      this.indiceEmpresa = Math.max(0, Math.min(this.empresas.length - 1, this.indiceEmpresa + (e.key === 'ArrowDown' ? 1 : -1)));
    }
    if (e.key === 'Enter' && this.sugerenciasAbiertas && this.empresas[this.indiceEmpresa]) { e.preventDefault(); this.seleccionarEmpresa(this.empresas[this.indiceEmpresa]); }
  }
  async sincronizar() {
    this.sincronizando = true; this.error = ''; let total = 0; const incidencias = new Set<string>();
    try { let mas = true; while (mas && !this.destruido) { const r = await firstValueFrom(this.api.sincronizar()); total += r.incorporadas; mas = r.hayMas; (r.incidencias || []).forEach(i => incidencias.add(i)); }
      this.mensaje = `${total} declaraciones incorporadas. Los borradores no se incluyen.`; this.error = [...incidencias].join(' '); this.actualizacion++; }
    catch (e) { this.mostrarError(e); } finally { this.sincronizando = false; }
  }
  alternarHistorial() {
    if (this.historialAbierto) {
      this.cerrarHistorial();
    } else {
      this.historialAbierto = true;
      this.cargarHistorial(1);
    }
  }
  private cerrarHistorial() {
    this.consultaHistorial?.unsubscribe();
    this.historialAbierto = false;
    this.cargandoHistorial = false;
    this.errorHistorial = false;
  }
  private actualizarHistorial(d: DeclaracionGestion) {
    const historial = this.historialExpediente;
    if (this.historialAbierto && (historial?.revision !== d.revision || historial?.estado !== d.estado)) this.cargarHistorial(1);
  }
  reintentarHistorial() { this.cargarHistorial(this.paginaSolicitada); }
  cargarHistorial(pagina: number) {
    if (!this.historialAbierto || !this.declaracion || this.declaracion.id.startsWith('fuente:')) return;
    this.consultaHistorial?.unsubscribe();
    this.paginaSolicitada = pagina;
    this.cargandoHistorial = true;
    this.errorHistorial = false;
    this.consultaHistorial = this.api.historial(this.declaracion.id, pagina).pipe(takeUntil(this.destruir)).subscribe({
      next: historial => {
        this.historialExpediente = historial;
        this.cargandoHistorial = false;
      },
      error: () => {
        this.errorHistorial = true;
        this.cargandoHistorial = false;
      },
    });
  }
  bs(valor: string | number | undefined) { return valor === undefined ? 'No registrado' : `Bs ${Number(valor).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
  aplicaNivelacionSmn(t: NonNullable<DeclaracionGestion['datos']['detalles']>[number]): boolean {
    if (typeof t.esPlanillaDiferencia === 'boolean') return t.esPlanillaDiferencia;
    if (Number(t.porcentajeAporte) === 3) return false;
    const smn = Number(t.smnVigente) || 3300;
    const hb = t.haberBasico !== undefined && t.haberBasico !== null ? Number(t.haberBasico) : Number(t.totalGanado);
    return Number.isFinite(hb) && hb < smn;
  }
  diferenciaSmnDetalle(t: NonNullable<DeclaracionGestion['datos']['detalles']>[number]): string {
    if (!this.aplicaNivelacionSmn(t)) return '0.00';
    if (t.esPlanillaDiferencia === true && t.baseCalculo !== undefined && t.baseCalculo !== null) {
      return Number(t.baseCalculo).toFixed(2);
    }
    const smn = Number(t.smnVigente) || 3300;
    const hb = t.haberBasico !== undefined && t.haberBasico !== null ? Number(t.haberBasico) : Number(t.totalGanado);
    return Math.max(0, smn - (Number(hb) || 0)).toFixed(2);
  }
  aporteDiferenciaDetalle(t: NonNullable<DeclaracionGestion['datos']['detalles']>[number]): string {
    if (!this.aplicaNivelacionSmn(t)) return '0.00';
    return (Number(this.diferenciaSmnDetalle(t)) * 0.10).toFixed(2);
  }
  tieneSigep(d: DeclaracionGestion | null | undefined): boolean {
    if (!d) return false;
    const trabajadores = d.datos?.portal?.trabajadores || [];
    return Boolean(d.datos?.portal?.sigep || trabajadores.some(t => t?.['origenSigep']));
  }
  trabajadoresSigep(d: DeclaracionGestion | null | undefined): Array<Record<string, any>> {
    return d?.datos?.portal?.trabajadores || [];
  }
  totalesAporteSigep(d: DeclaracionGestion | null | undefined) {
    if (!d) return null;
    const totales = d.datos?.portal?.totales || {};
    return {
      totalGanado: totales['totalGanadoGlobal'] ?? null,
      aporteBase: totales['subtotalPlanillaGeneral'] ?? d.datos.aporte,
      diferenciaSmn: totales['totalDiferenciaSmn'] ?? 0,
      aporteDiferencia: totales['subtotalPlanillaDiferencia'] ?? 0,
      aporteTotal: d.datos.aporte,
    };
  }
  descargandoSigepOriginal = false;
  descargandoSigepConvalidada = false;
  async descargarSigepExcel(d: DeclaracionGestion, convalidada: boolean) {
    if (convalidada ? this.descargandoSigepConvalidada : this.descargandoSigepOriginal) return;
    if (convalidada) this.descargandoSigepConvalidada = true;
    else this.descargandoSigepOriginal = true;
    this.error = '';
    try {
      const peticion = convalidada
        ? this.api.sigepConvalidada(d.id, this.operacionId ?? undefined)
        : this.api.sigepOriginal(d.id, this.operacionId ?? undefined);
      const blob = await firstValueFrom(peticion);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${convalidada ? 'planilla-convalidada-sigep' : 'planilla-original-sigep'}-${d.codigo}-${d.periodo}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.descargandoSigepOriginal = false;
      this.descargandoSigepConvalidada = false;
    }
  }
  private mostrarError(e: unknown) { this.error = this.textoError(e); }
  private textoError(e: unknown) { const error = e as { error?: { error?: { message?: string } } }; return error?.error?.error?.message || 'No se pudo completar la operación. Verifique la conexión y reintente.'; }
}
