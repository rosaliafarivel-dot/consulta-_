import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom, Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { GestionPlanillasService } from './gestion-planillas.service';
import { ArchivoGestion, DeclaracionGestion, EmpresaGestion, EventoGestion, PagoGestion, RequisitoGestion, TipoRequisito } from './gestion-planillas.model';

@Component({ standalone: false, selector: 'app-planillas', templateUrl: './planillas.page.html', styleUrls: ['./planillas.page.scss'] })
export class PlanillasPage implements OnInit, OnDestroy {
  private readonly api = inject(GestionPlanillasService);
  private readonly sanitizer = inject(DomSanitizer);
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
  pago: PagoGestion = { banco: '', comprobante: '', fechaPago: '', fechaPresencial: '', monto: '' };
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
    this.api.sesion().pipe(takeUntil(this.destruir)).subscribe({ next: s => { this.puedeRevisar = s.puedeRevisar; }, error: e => this.mostrarError(e) });
    this.busquedaEmpresas.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargarEmpresas());
    this.cargarEmpresas();
  }
  ngOnDestroy() { this.destruido = true; this.consulta?.unsubscribe(); this.consultaEmpresas?.unsubscribe(); this.destruir.next(); this.destruir.complete(); this.cerrarVisor(); }
  cambiarVista(vista: 'seguimiento' | 'revision' | 'historial') { if (!this.guardando && !this.confirmacion) this.vista = vista; }
  abrir(id: string, origen: 'seguimiento' | 'historial') { this.origen = origen; this.vista = 'revision'; this.cargar(id); }
  cargar(id?: string) {
    if (this.guardando) return;
    if (!id && !this.codigo.trim()) { this.error = 'Introduzca el código COT-01 completo.'; return; }
    this.consulta?.unsubscribe(); this.cerrarVisor(); this.error = ''; this.mensaje = ''; this.cargando = true; this.declaracion = null; this.auditoriaAbierta = false;
    this.consulta = (id ? this.api.detalle(id) : this.api.buscar(this.codigo.trim())).subscribe({ next: d => { this.recibir(d); this.cargando = false; }, error: e => { this.mostrarError(e); this.cargando = false; } });
  }
  private recibir(d: DeclaracionGestion) {
    this.declaracion = d; this.codigo = d.codigo; this.observaciones = {}; this.inconsistencias = {};
    d.requisitos.forEach(r => { this.observaciones[r.tipo] = r.verificacion?.observaciones || ''; this.inconsistencias[r.tipo] = r.verificacion?.inconsistencia || false; });
    this.pago = d.pagoVerificado ? { ...d.pagoVerificado } : { banco: '', comprobante: '', fechaPago: '', fechaPresencial: '', monto: '' };
  }
  get editable() { return this.declaracion?.estado === 'PENDIENTE' && this.declaracion.permisos.revisar && !this.guardando; }
  get verificados() { return this.declaracion?.requisitos.filter(r => r.aplica && r.verificado).length || 0; }
  get aplicables() { return this.declaracion?.requisitos.filter(r => r.aplica).length || 0; }
  get cambiosSinGuardar() {
    return !!this.declaracion && (this.declaracion.requisitos.some(r => (this.observaciones[r.tipo] || '') !== (r.verificacion?.observaciones || '') || !!this.inconsistencias[r.tipo] !== !!r.verificacion?.inconsistencia)
      || (['banco', 'comprobante', 'fechaPago', 'fechaPresencial', 'monto'] as const).some(k => this.pago[k] !== (this.declaracion?.pagoVerificado?.[k] || '')));
  }
  get aprobarHabilitado() { return this.editable && !this.cambiosSinGuardar && this.declaracion?.impedimentos.length === 0; }
  cambiarCheck(r: RequisitoGestion, evento: Event) {
    const input = evento.target as HTMLInputElement; const valor = input.checked; input.checked = r.verificado; this.verificar(r, valor);
  }
  verificar(r: RequisitoGestion, valor: boolean) {
    if (!this.declaracion || !this.editable) return;
    this.guardando = true; this.error = '';
    const otrasObservaciones = { ...this.observaciones }, otrasIncidencias = { ...this.inconsistencias }, pago = { ...this.pago };
    this.api.verificar(this.declaracion, r.tipo, valor, this.observaciones[r.tipo] || '', this.inconsistencias[r.tipo] || false, r.tipo === 'PAGO' ? this.pago : undefined)
      .pipe(takeUntil(this.destruir)).subscribe({ next: d => { this.recibir(d); d.requisitos.filter(item => item.tipo !== r.tipo).forEach(item => { this.observaciones[item.tipo] = otrasObservaciones[item.tipo]; this.inconsistencias[item.tipo] = otrasIncidencias[item.tipo]; }); if (r.tipo !== 'PAGO') this.pago = pago; this.guardando = false; this.actualizacion++; this.mensaje = 'Verificación guardada con usuario y fecha.'; }, error: e => { this.guardando = false; this.mostrarError(e); } });
  }
  adjuntar(r: RequisitoGestion, evento: Event) {
    const input = evento.target as HTMLInputElement; const archivo = input.files?.[0]; input.value = '';
    if (!archivo || !this.declaracion || !this.editable) return;
    if (this.cambiosSinGuardar) { this.error = 'Guarde los cambios de revisión antes de adjuntar otro archivo.'; return; }
    if (archivo.size > 15 * 1024 * 1024) { this.error = 'El archivo supera los 15 MB.'; return; }
    this.guardando = true; this.error = '';
    this.api.adjuntar(this.declaracion, r.tipo, archivo).pipe(takeUntil(this.destruir)).subscribe({ next: d => { this.recibir(d); this.guardando = false; this.mensaje = 'Copia interna guardada. Verifique manualmente el requisito completo.'; }, error: e => { this.guardando = false; this.mostrarError(e); } });
  }
  async abrirArchivo(a: ArchivoGestion) {
    if (!this.declaracion) return;
    this.error = ''; const secuencia = ++this.visorSecuencia; const id = this.declaracion.id;
    try { const blob = await firstValueFrom(this.api.archivo(id, a.id)); if (secuencia === this.visorSecuencia && !this.destruido) { this.mostrarVisor(blob, a.nombre); this.visorArchivo = a; } }
    catch (e) { this.mostrarError(e); if (this.editable && this.declaracion.id === id) { const r = this.declaracion.requisitos.find(item => item.tipo === a.tipo); if (r?.verificado) this.verificar(r, false); } }
  }
  private mostrarVisor(blob: Blob, nombre: string) {
    this.cerrarVisor();
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(blob.type)) throw new Error('Formato no compatible.');
    const url = URL.createObjectURL(blob);
    // Sólo URLs blob creadas desde el endpoint autenticado, nunca URLs del usuario.
    this.visor = { url, segura: this.sanitizer.bypassSecurityTrustResourceUrl(url), nombre, mime: blob.type };
  }
  cerrarVisor() { this.visorSecuencia++; if (this.visor) URL.revokeObjectURL(this.visor.url); this.visor = null; this.visorArchivo = null; }
  errorVisor() {
    const archivo = this.visorArchivo; this.cerrarVisor(); this.error = 'El documento no pudo visualizarse. No debe considerarse verificado.';
    const r = this.declaracion?.requisitos.find(item => item.tipo === archivo?.tipo);
    if (r && this.editable) { this.observaciones[r.tipo] = 'No se pudo visualizar el documento.'; this.inconsistencias[r.tipo] = true; this.verificar(r, false); }
  }
  descargar() { if (!this.visor) return; const a = document.createElement('a'); a.href = this.visor.url; a.download = this.visor.nombre; a.click(); }
  imprimir() { if (this.visor) window.open(this.visor.url, '_blank', 'noopener,noreferrer'); }
  prepararDecision(tipo: 'APROBADA' | 'RECHAZADA') {
    if (!this.editable || (tipo === 'APROBADA' && !this.aprobarHabilitado)) return;
    this.confirmacion = tipo; this.motivo = ''; this.confirmarRevision = false; this.claveOperacion = crypto.randomUUID(); this.error = '';
  }
  confirmar() {
    if (!this.declaracion || !this.confirmacion || !this.confirmarRevision || this.guardando || (this.confirmacion === 'RECHAZADA' && !this.motivo.trim())) return;
    this.guardando = true; this.error = '';
    this.api.decidir(this.declaracion, this.confirmacion, this.motivo, this.claveOperacion).pipe(takeUntil(this.destruir)).subscribe({ next: d => {
      this.recibir(d); this.guardando = false; this.confirmacion = null; this.actualizacion++;
      this.mensaje = d.avisoRecibo || `Declaración ${d.estado === 'APROBADA' ? 'aprobada' : 'rechazada'}. Decisión definitiva registrada.`;
    }, error: e => { this.guardando = false; this.mostrarError(e); if (e.status === 409) this.confirmacion = null; } });
  }
  async reimprimir() {
    if (!this.declaracion?.decision?.recibo || this.guardando) return;
    this.guardando = true; this.error = '';
    try { const b = await firstValueFrom(this.api.recibo(this.declaracion.id)); if (!this.destruido) this.mostrarVisor(b, `${this.declaracion.decision.recibo.numero}.pdf`); }
    catch (e) { this.mostrarError(e); } finally { this.guardando = false; }
  }
  buscarEmpresas() { this.consultaEmpresas?.unsubscribe(); this.busquedaEmpresas.next(); }
  cargarEmpresas() {
    this.consultaEmpresas?.unsubscribe(); this.cargandoEmpresas = true; this.errorEmpresas = '';
    this.consultaEmpresas = this.api.empresas(this.textoEmpresa).subscribe({ next: empresas => { this.empresas = empresas; this.cargandoEmpresas = false; }, error: e => { this.empresas = []; this.cargandoEmpresas = false; this.errorEmpresas = this.textoError(e); } });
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
