import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Component, inject, NgZone, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom, interval, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { GestionPlanillasService } from './gestion-planillas.service';
import { ArchivoGestion, DeclaracionGestion, EmpresaGestion, EventoGestion, PagoGestion, RequisitoGestion, TipoRequisito } from './gestion-planillas.model';

@Component({ standalone: false, selector: 'app-planillas', templateUrl: './planillas.page.html', styleUrls: ['./planillas.page.scss'] })
export class PlanillasPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly tiempoReal = inject(TiempoRealPlanillasService);
  conectado = false;
  actualizacionPendiente = false;
  sugerenciasAbiertas = false;
  indiceEmpresa = -1;
  fuenteAbierta: TipoRequisito | null = null;
  faltantes: Partial<Record<TipoRequisito, boolean>> = {};
  private readonly api = inject(GestionPlanillasService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly zona = inject(NgZone);
  private readonly destruir = new Subject<void>();
  private readonly busquedaEmpresas = new Subject<void>();
  private consulta?: Subscription;
  private consultaEmpresas?: Subscription;
  vista: 'seguimiento' | 'revision' | 'historial' = 'seguimiento';
  origen: 'seguimiento' | 'historial' = 'seguimiento';
  codigo = '';
  declaracion: DeclaracionGestion | null = null;
  empresas: EmpresaGestion[] = [];
  empresa: EmpresaGestion | null = null;
  textoEmpresa = '';
  cargandoEmpresas = false;
  errorEmpresas = '';
  puedeRevisar = false;
  cargando = false;
  guardando = false;
  sincronizando = false;
  error = '';
  mensaje = '';
  actualizacion = 0;
  observaciones: Partial<Record<TipoRequisito, string>> = {};
  inconsistencias: Partial<Record<TipoRequisito, boolean>> = {};
  private desfaseReloj = 0;
  pago: PagoGestion = this.nuevoPago();
  confirmacion: 'APROBADA' | 'RECHAZADA' | null = null;
  motivo = '';
  confirmarRevision = false;
  claveOperacion = '';
  eventos: EventoGestion[] = [];
  paginaAuditoria = 1;
  auditoriaAbierta = false;
  cargandoAuditoria = false;
  visor: { url: string; segura: SafeResourceUrl; nombre: string; mime: string } | null = null;
  private visorArchivo: ArchivoGestion | null = null;
  private visorSecuencia = 0;
  private destruido = false;

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntil(this.destruir)).subscribe(params => {
      const id = params.get('declaracion');
      if (id && /^[a-f0-9-]{36}$/i.test(id)) this.abrir(id, 'historial');
    });
    this.zona.runOutsideAngular(() => interval(1000).pipe(takeUntil(this.destruir)).subscribe(() => {
      const hoy = this.fechaHoyBolivia();
      if (!this.declaracion?.pagoVerificado && this.pago.fechaPresencial !== hoy) {
        this.zona.run(() => { this.pago.fechaPresencial = hoy; });
      }
    }));
    this.api.sesion().pipe(takeUntil(this.destruir)).subscribe({ next: s => { this.puedeRevisar = s.puedeRevisar; }, error: e => this.mostrarError(e) });
    this.busquedaEmpresas.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargarEmpresas());
    this.tiempoReal.observar().pipe(takeUntil(this.destruir)).subscribe(e => {
      this.conectado = e.conectado;
      if (!e.cambio) return;
      this.actualizacion++;
      const d = this.declaracion;
      if (!d || this.cargando) return;
      if (this.guardando) return;
      this.consulta?.unsubscribe();
      this.consulta = this.api.detalle(d.id).subscribe({ next: nuevo => {
        if (this.declaracion?.id !== d.id) return;
        if (nuevo.revision === this.declaracion.revision && nuevo.estado === this.declaracion.estado) return;
        if (this.guardando || this.confirmacion || this.cambiosSinGuardar) { this.actualizacionPendiente = true; return; }
        this.recibir(nuevo);
      }, error: e => this.mostrarError(e) });
    });
  }
  ngOnDestroy() { this.destruido = true; this.consulta?.unsubscribe(); this.consultaEmpresas?.unsubscribe(); this.destruir.next(); this.destruir.complete(); this.cerrarVisor(); }
  cambiarVista(vista: 'seguimiento' | 'revision' | 'historial') { if (!this.guardando && !this.confirmacion) this.vista = vista; }
  abrir(id: string, origen: 'seguimiento' | 'historial') { this.origen = origen; this.vista = 'revision'; this.cargar(id); }
  cargar(id?: string) {
    if (this.guardando) return;
    if (!id && !this.codigo.trim()) { this.error = 'Introduzca el código COT-01 completo.'; return; }
    this.consulta?.unsubscribe(); this.cerrarVisor(); this.error = ''; this.mensaje = ''; this.cargando = true; this.declaracion = null; this.auditoriaAbierta = false; this.confirmacion = null; this.motivo = ''; this.eventos = []; this.observaciones = {}; this.inconsistencias = {}; this.faltantes = {}; this.fuenteAbierta = null;
    this.consulta = (id ? this.api.detalle(id) : this.api.buscar(this.codigo.trim())).subscribe({ next: d => { this.recibir(d); this.cargando = false; }, error: e => { this.mostrarError(e); this.cargando = false; } });
  }
  private recibir(d: DeclaracionGestion) {
    this.declaracion = d; this.codigo = d.codigo || ''; this.observaciones = {}; this.inconsistencias = {}; this.faltantes = {}; this.actualizacionPendiente = false;
    d.requisitos.forEach(r => { this.observaciones[r.tipo] = r.verificacion?.observaciones || ''; this.inconsistencias[r.tipo] = r.verificacion?.inconsistencia || false; this.faltantes[r.tipo] = r.verificacion?.faltante || false; });
    const fechaServidor = Date.parse(d.parametrosPago?.fechaServidor || '');
    this.desfaseReloj = Number.isFinite(fechaServidor) ? fechaServidor - Date.now() : 0;
    this.pago = d.pagoVerificado ? { ...d.pagoVerificado } : this.nuevoPago();
  }
  private fechaHoyBolivia() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date(Date.now() + this.desfaseReloj)); }
  private nuevoPago(): PagoGestion { return { banco: this.declaracion?.parametrosPago?.banco || 'Banco Unión S.A.', comprobante: '', fechaPago: '', fechaPresencial: this.fechaHoyBolivia(), monto: '' }; }
  get editable() { return this.declaracion?.estado === 'PENDIENTE' && this.declaracion.permisos.revisar && !this.guardando; }
  get verificados() { return this.declaracion?.requisitos.filter(r => r.aplica && r.verificado).length || 0; }
  get aplicables() { return this.declaracion?.requisitos.filter(r => r.aplica).length || 0; }
  get cambiosSinGuardar() {
    return !!this.declaracion && (this.declaracion.requisitos.some(r => (this.observaciones[r.tipo] || '') !== (r.verificacion?.observaciones || '') || !!this.inconsistencias[r.tipo] !== !!r.verificacion?.inconsistencia || !!this.faltantes[r.tipo] !== !!r.verificacion?.faltante)
      || (['comprobante', 'fechaPago', 'monto'] as const).some(k => this.pago[k] !== (this.declaracion?.pagoVerificado?.[k] || '')));
  }
  get pagoCompleto(): boolean {
    const monto = Number(this.declaracion?.pagoVerificado?.monto);
    return monto > 0 && monto === Number(this.declaracion?.total);
  }
  get aprobarHabilitado() { return this.editable && this.pagoCompleto && !this.cambiosSinGuardar && this.declaracion?.impedimentos.length === 0; }
  cambiarCheck(r: RequisitoGestion, evento: Event) {
    const input = evento.target as HTMLInputElement; const valor = input.checked; input.checked = r.verificado; this.verificar(r, valor);
  }
  verificar(r: RequisitoGestion, valor: boolean) {
    if (!this.declaracion || !this.editable) return;
    this.guardando = true; this.error = '';
    const otrasObservaciones = { ...this.observaciones }, otrasIncidencias = { ...this.inconsistencias }, otrosFaltantes = { ...this.faltantes }, pago = { ...this.pago };
    this.api.verificar(this.declaracion, r.tipo, valor, this.observaciones[r.tipo] || '', this.inconsistencias[r.tipo] || false, r.tipo === 'PAGO' ? this.pago : undefined, this.faltantes[r.tipo] || false)
      .pipe(takeUntil(this.destruir)).subscribe({ next: d => { this.recibir(d); d.requisitos.filter(item => item.tipo !== r.tipo).forEach(item => { this.observaciones[item.tipo] = otrasObservaciones[item.tipo]; this.inconsistencias[item.tipo] = otrasIncidencias[item.tipo]; this.faltantes[item.tipo] = otrosFaltantes[item.tipo]; }); if (r.tipo !== 'PAGO') this.pago = pago; this.guardando = false; this.actualizacion++; this.mensaje = 'Verificación guardada con usuario y fecha.'; }, error: e => { this.guardando = false; this.mostrarError(e); } });
  }
  async abrirArchivo(a: ArchivoGestion) {
    if (!this.declaracion) return;
    this.error = ''; const secuencia = ++this.visorSecuencia; const id = this.declaracion.id;
    try { const blob = await firstValueFrom(this.api.archivo(id, a.id)); if (secuencia === this.visorSecuencia && !this.destruido) { this.mostrarVisor(blob, a.nombre); this.visorArchivo = a; } }
    catch (e) { this.mostrarError(e); }
  }
  async abrirRecibo(complementaria = false) {
    if (!this.declaracion?.decision?.recibo) return;
    const d = this.declaracion;
    const secuencia = ++this.visorSecuencia;
    try {
      const blob = await firstValueFrom(complementaria ? this.api.complementaria(d.id) : this.api.recibo(d.id));
      if (secuencia === this.visorSecuencia && !this.destruido) this.mostrarVisor(blob, `${complementaria ? d.decision?.recibo?.numeroComplementaria : d.decision?.recibo?.numero}.pdf`);
    } catch (e) { this.mostrarError(e); }
  }
  async descargarReciboExcel() {
    const d = this.declaracion;
    if (!d?.decision?.recibo) return;
    this.error = '';
    try {
      const blob = await firstValueFrom(this.api.reciboExcel(d.id));
      if (this.destruido) return;
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url; enlace.download = `${d.decision.recibo.numero}.xlsx`; enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { this.mostrarError(e); }
  }
  private mostrarVisor(blob: Blob, nombre: string) {
    this.cerrarVisor();
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(blob.type)) throw new Error('Formato no compatible.');
    const url = URL.createObjectURL(blob);
    // Sólo URLs blob creadas desde el endpoint autenticado, nunca URLs del usuario.
    this.visor = { url, segura: this.sanitizer.bypassSecurityTrustResourceUrl(url), nombre, mime: blob.type };
  }
  cerrarVisor() { this.visorSecuencia++; if (this.visor) URL.revokeObjectURL(this.visor.url); this.visor = null; this.visorArchivo = null; }
  errorVisor() { this.cerrarVisor(); this.error = 'No se pudo visualizar el archivo. Puede reintentar; su revisión presencial no se ha modificado.'; }
  descargar() { if (!this.visor) return; const a = document.createElement('a'); a.href = this.visor.url; a.download = this.visor.nombre; a.click(); }
  imprimir() { if (this.visor) window.open(this.visor.url, '_blank', 'noopener,noreferrer'); }
  prepararDecision(tipo: 'APROBADA' | 'RECHAZADA') {
    if (!this.editable || (tipo === 'APROBADA' && !this.aprobarHabilitado)) return;
    this.confirmacion = tipo; this.motivo = ''; this.confirmarRevision = false; this.claveOperacion = crypto.randomUUID(); this.error = '';
  }
  confirmar() {
    if (!this.declaracion || !this.confirmacion || !this.confirmarRevision || this.guardando || (this.confirmacion === 'APROBADA' && !this.aprobarHabilitado) || (this.confirmacion === 'RECHAZADA' && !this.motivo.trim())) return;
    this.guardando = true; this.error = '';
    this.api.decidir(this.declaracion, this.confirmacion, this.motivo, this.claveOperacion).pipe(takeUntil(this.destruir)).subscribe({ next: d => {
      this.recibir(d); this.guardando = false; this.confirmacion = null; this.actualizacion++;
      this.mensaje = d.avisoRecibo || `Declaración ${d.estado === 'APROBADA' ? 'aprobada' : 'rechazada'}. Decisión definitiva registrada.`;
    }, error: e => { this.guardando = false; this.mostrarError(e); if (e.status === 409) this.confirmacion = null; } });
  }
  get problemasFinancieros() { return (this.declaracion?.impedimentos || []).filter(p => !this.declaracion?.requisitos.some(r => p.startsWith(r.nombre + ':'))); }
  get problemasDocumentales() { return (this.declaracion?.requisitos || []).filter(r => r.aplica && !r.verificado); }
  estadoRequisito(r: RequisitoGestion) {
    return !r.aplica ? 'No aplica' : r.verificado ? 'Verificado' : r.verificacion?.inconsistencia ? 'Documento observado' : r.verificacion?.faltante ? 'No presentado' : 'Pendiente de verificación';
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
  cargarAuditoria(pagina = 1) {
    if (!this.declaracion) return;
    this.cargandoAuditoria = true; this.auditoriaAbierta = true; const id = this.declaracion.id;
    this.api.auditoria(id, pagina).pipe(takeUntil(this.destruir)).subscribe({ next: eventos => { if (this.declaracion?.id === id) { this.eventos = eventos; this.paginaAuditoria = pagina; } this.cargandoAuditoria = false; }, error: e => { this.cargandoAuditoria = false; this.mostrarError(e); } });
  }
  bs(valor: string | undefined) { return valor === undefined ? 'No registrado' : `Bs ${Number(valor).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
  private mostrarError(e: unknown) { this.error = this.textoError(e); }
  private textoError(e: unknown) { const error = e as { error?: { error?: { message?: string } } }; return error?.error?.error?.message || 'No se pudo completar la operación. Verifique la conexión y reintente.'; }
}
