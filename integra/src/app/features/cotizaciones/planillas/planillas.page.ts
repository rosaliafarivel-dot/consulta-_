import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Component, ElementRef, inject, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom, interval, Subject, Subscription, timer } from 'rxjs';
import { debounceTime, switchMap, takeUntil } from 'rxjs/operators';
import { alertCircleOutline, checkmarkCircleOutline, chevronDownOutline, closeCircleOutline, informationCircleOutline, listOutline, timeOutline } from 'ionicons/icons';
import { GestionPlanillasService } from './gestion-planillas.service';
import { datosPdfPortal, tiposPdf } from './documentos-portal';
import { PortalDocumentosPdfService } from '../portal-empleador/services/portal-documentos-pdf.service';
import { AccionDocumento, ArchivoGestion, DeclaracionGestion, EmpresaGestion, EstadoDeclaracion, EstadoDocumento, HistorialExpediente, PagoGestion, RequisitoGestion, TipoRequisito, VerificacionGestion } from './gestion-planillas.model';

interface RevisionDocumento {
  observaciones: string;
  motivo: string;
  rechazando: boolean;
  intentoAceptar: boolean;
  error: string;
  archivoId: string | null;
  pago: PagoGestion;
  comprobacion?: { numero: string; mensaje: string; pendiente: boolean };
}

const ESTADOS_DOCUMENTALES: Record<EstadoDocumento, { etiqueta: string; icono: string }> = {
  EN_REVISION: { etiqueta: 'En revisión', icono: 'time-outline' },
  ACEPTADO: { etiqueta: 'Aceptado', icono: 'checkmark-circle-outline' },
  RECHAZADO: { etiqueta: 'Rechazado', icono: 'close-circle-outline' },
};
const MENSAJE_EXPLICACION = 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.';
const MENSAJE_DOCUMENTOS_PENDIENTES = 'Existen documentos pendientes de revisión. Debe aceptar o rechazar individualmente todos los documentos antes de continuar';

@Component({ standalone: false, selector: 'app-planillas', templateUrl: './planillas.page.html', styleUrls: ['./planillas.page.scss'] })
export class PlanillasPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly tiempoReal = inject(TiempoRealPlanillasService);
  conectado = false;
  actualizacionPendiente = false;
  sugerenciasAbiertas = false;
  indiceEmpresa = -1;
  readonly estadosDocumentales = ESTADOS_DOCUMENTALES;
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
  private readonly pdf = inject(PortalDocumentosPdfService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly zona = inject(NgZone);
  private readonly destruir = new Subject<void>();
  private readonly busquedaEmpresas = new Subject<void>();
  private consulta?: Subscription;
  private consultaEmpresas?: Subscription;
  private consultaHistorial?: Subscription;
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
  private desfaseReloj = 0;
  pago: PagoGestion = this.nuevoPago();
  confirmacion: 'APROBADA' | 'RECHAZADA' | null = null;
  motivo = '';
  confirmarRevision = false;
  claveOperacion = '';
  historialExpediente: HistorialExpediente | null = null;
  historialAbierto = false;
  cargandoHistorial = false;
  errorHistorial = false;
  private paginaSolicitada = 1;
  visor: { url: string; segura: SafeResourceUrl; nombre: string; mime: string; generadoLocalmente: boolean } | null = null;
  visorCargando = false;
  zoomImagen = 1;
  private visorSecuencia = 0;
  private destruido = false;

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntil(this.destruir)).subscribe(params => {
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
      const d = this.declaracion;
      if (!d || this.cargando) return;
      if (this.guardando) return;
      this.consulta?.unsubscribe();
      this.consulta = this.api.detalle(d.id).subscribe({ next: nuevo => {
        if (this.declaracion?.id !== d.id) return;
        if (nuevo.revision === this.declaracion.revision && nuevo.estado === this.declaracion.estado) {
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
  ngOnDestroy() { this.destruido = true; this.consulta?.unsubscribe(); this.consultaEmpresas?.unsubscribe(); this.destruir.next(); this.destruir.complete(); this.cerrarVisor(); }
  cambiarVista(vista: 'seguimiento' | 'revision' | 'historial') { if (!this.guardando && !this.confirmacion) this.vista = vista; }
  abrir(id: string, origen: 'seguimiento' | 'historial') { this.origen = origen; this.vista = 'revision'; this.cargar(id); }
  cargar(id?: string) {
    if (this.guardando) return;
    if (!id && !this.codigo.trim()) { this.error = 'Introduzca el código COT-01 completo.'; return; }
    this.consulta?.unsubscribe(); this.cerrarVisor(); this.error = ''; this.mensaje = ''; this.cargando = true; this.declaracion = null;
    this.cerrarHistorial(); this.historialExpediente = null;
    this.confirmacion = null; this.motivo = ''; this.limpiarEdiciones(); this.desplegados.clear(); this.justificacion = '';
    this.errorDesactivacion = ''; this.enfoqueAlCerrarDecision = null; this.resaltarPendientes = false;
    this.consulta = (id ? this.api.detalle(id) : this.api.buscar(this.codigo.trim())).subscribe({ next: d => { this.recibir(d); this.cargando = false; }, error: e => { this.mostrarError(e); this.cargando = false; } });
  }
  private recibir(d: DeclaracionGestion, conservar = false, excluir?: string) {
    const borradores = conservar ? new Map<string, RevisionDocumento>(this.documentosEditables().filter(({ r, v }) => this.hayCambios(r, v))
      .map(({ r, v }) => [this.clave(r, v), this.edicion(r, v)])) : new Map<string, RevisionDocumento>();
    this.limpiarEdiciones();
    this.declaracion = d; this.codigo = d.codigo || ''; this.actualizacionPendiente = false; this.errorDesactivacion = '';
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
  get aprobarHabilitado() { return this.cierreHabilitado && this.pagoCompleto && !this.cambiosSinGuardar && this.declaracion?.impedimentos.length === 0; }
  clave(r: RequisitoGestion, v?: VerificacionGestion) { return `${r.tipo}-${v?.instancia || 'principal'}`; }
  seguirRequisito(_: number, r: RequisitoGestion) { return r.tipo; }
  seguirDocumento(_: number, v: VerificacionGestion) { return v.instancia; }
  alternarDocumento(e: Event, clave: string) {
    if ((e.currentTarget as HTMLDetailsElement).open) this.desplegados.add(clave);
    else this.desplegados.delete(clave);
  }
  private documentosEditables() {
    const documentos: { r: RequisitoGestion; v?: VerificacionGestion }[] = [];
    for (const r of this.declaracion?.requisitos || []) {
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
  edicion(r: RequisitoGestion, v?: VerificacionGestion): RevisionDocumento {
    const clave = this.clave(r, v);
    let edicion = this.ediciones.get(clave);
    if (!edicion) {
      const revision = v || r.verificacion;
      const registrado = this.pagoRegistrado(r, v);
      edicion = { observaciones: this.observacionRegistrada(revision), motivo: this.motivoRegistrado(revision),
        rechazando: false, intentoAceptar: false, error: '', archivoId: revision?.archivoId || null,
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
  private hayCambios(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.ediciones.get(this.clave(r, v));
    if (!e) return false;
    const revision = v || r.verificacion, pago = this.pagoRegistrado(r, v);
    return e.rechazando || e.observaciones !== this.observacionRegistrada(revision) || e.archivoId !== (revision?.archivoId || null)
      || (['comprobante', 'fechaPago', 'monto'] as const).some(k => e.pago[k] !== (pago?.[k] || ''));
  }
  private adicionalConDatos(r: RequisitoGestion, v: VerificacionGestion) {
    const e = this.edicion(r, v);
    return Boolean(v.verificado || v.inconsistencia || v.faltante || v.presentado || v.observaciones?.trim() || v.archivoId || v.pago ||
      e.observaciones.trim() || (e.rechazando && e.motivo.trim()) || e.archivoId ||
        e.pago.comprobante.trim() || e.pago.fechaPago || e.pago.monto.trim());
  }
  estadoVisible(r: RequisitoGestion, v?: VerificacionGestion) {
    return this.hayCambios(r, v) ? 'EN_REVISION' : this.estado(v || r.verificacion);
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
  esComprobante(r: RequisitoGestion) { return r.tipo === 'PAGO' || r.tipo === 'PAGO_GESTORA'; }
  private normalizar(numero: string) { return numero.trim().replace(/[a-z]/g, letra => letra.toUpperCase()); }
  private repetidos() {
    const usados = new Set<string>(), repetidos = new Set<string>();
    for (const { r, v } of this.documentosEditables()) {
      if (!this.esComprobante(r)) continue;
      const numero = this.normalizar(this.edicion(r, v).pago.comprobante);
      if (numero && usados.has(numero)) repetidos.add(numero);
      if (numero) usados.add(numero);
    }
    return repetidos;
  }
  get duplicidadLocal() { return this.repetidos().size > 0; }
  errorComprobante(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.edicion(r, v);
    if (this.repetidos().has(this.normalizar(e.pago.comprobante))) {
      return 'El número de transferencia bancaria ingresado ya se encuentra registrado en esta revisión documental. No está permitido utilizar un mismo comprobante de pago más de una vez.';
    }
    return e.comprobacion?.mensaje || (e.intentoAceptar && !e.pago.comprobante.trim() ? 'Indique el número de comprobante.' : '');
  }
  validarComprobante(r: RequisitoGestion, v?: VerificacionGestion) {
    const id = this.declaracion?.id;
    const clave = this.clave(r, v), edicion = this.edicion(r, v), numero = edicion.pago.comprobante.trim();
    this.consultasComprobante.get(clave)?.unsubscribe();
    edicion.comprobacion = undefined;
    if (!id || !numero || numero === this.pagoRegistrado(r, v)?.comprobante) return;
    edicion.comprobacion = { numero, pendiente: true, mensaje: '' };
    const consulta = timer(350).pipe(switchMap(() => this.api.comprobar(id, r.tipo, v?.instancia || 'principal', numero)), takeUntil(this.destruir))
      .subscribe({ next: resultado => { edicion.comprobacion = { numero, pendiente: false, mensaje: resultado.disponible ? '' :
        [resultado.mensaje, resultado.referencia && `Referencia: ${resultado.referencia}`].filter(Boolean).join(' ') }; },
      error: e => { edicion.comprobacion = { numero, pendiente: false, mensaje: this.textoError(e) }; } });
    this.consultasComprobante.set(clave, consulta);
  }
  editarNumero(r: RequisitoGestion, v: VerificacionGestion | undefined, numero: string) {
    this.edicion(r, v).pago.comprobante = numero;
    this.validarComprobante(r, v);
  }
  errorFechaPago(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.edicion(r, v);
    if (!e.intentoAceptar) return '';
    if (!e.pago.fechaPago) return 'Indique la fecha del depósito.';
    return e.pago.fechaPago > this.fechaHoyBolivia() || e.pago.fechaPago > e.pago.fechaPresencial ?
      'La fecha del depósito debe ser igual o anterior a la de presentación y al día actual.' : '';
  }
  errorMontoPago(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.edicion(r, v);
    if (!e.intentoAceptar) return '';
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(e.pago.monto) || Number(e.pago.monto) <= 0) return 'Indique un importe mayor que cero, con hasta dos decimales.';
    const total = Number(this.declaracion?.total);
    if (this.declaracion?.excepcional) return Number(e.pago.monto) > total ? 'El importe supera el total liquidado.' : '';
    return Number(e.pago.monto) !== total ? 'El importe del comprobante debe coincidir con el total liquidado.' : '';
  }
  aceptarDocumento(r: RequisitoGestion, v?: VerificacionGestion) {
    if (!this.editable) return;
    const e = this.edicion(r, v);
    e.intentoAceptar = true;
    e.error = '';
    if (this.esComprobante(r) && (e.comprobacion?.pendiente || this.errorComprobante(r, v) ||
      (r.tipo === 'PAGO' && (this.errorFechaPago(r, v) || this.errorMontoPago(r, v))))) return;
    this.verificar(r, v, 'REVISAR', 'ACEPTADO');
  }
  abrirRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion) {
    if (!this.editable) return;
    const e = this.edicion(r, v);
    e.rechazando = true;
    e.intentoAceptar = false;
    e.error = '';
    requestAnimationFrame(() => document.getElementById(`motivo-${this.clave(r, v)}`)?.focus());
  }
  cancelarRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.edicion(r, v);
    e.rechazando = false;
    e.motivo = this.motivoRegistrado(v || r.verificacion);
    e.error = '';
  }
  confirmarRechazoDocumento(r: RequisitoGestion, v?: VerificacionGestion) {
    const e = this.edicion(r, v);
    if (this.editable && e.rechazando && e.motivo.trim()) this.verificar(r, v, 'REVISAR', 'RECHAZADO');
  }
  verificar(r: RequisitoGestion, v: VerificacionGestion | undefined, accion: AccionDocumento, resultado?: 'ACEPTADO' | 'RECHAZADO') {
    if (!this.declaracion || !this.editable) return;
    const confirmarRetiro = accion === 'RETIRAR' && !!v && this.adicionalConDatos(r, v);
    if (accion === 'RETIRAR' && (!v?.instancia || v.instancia === 'principal')) return;
    if (confirmarRetiro && !window.confirm('¿Eliminar este documento adicional? Los datos guardados quedarán en el historial y los comprobantes conservarán su reserva.')) return;
    const e = this.edicion(r, v);
    const revisando = accion === 'REVISAR';
    if (revisando && !resultado) return;
    const instancia = accion === 'AGREGAR' ? crypto.randomUUID() : v?.instancia || 'principal';
    const clave = `${r.tipo}-${instancia}`;
    const verificado = revisando && resultado === 'ACEPTADO';
    const rechazado = revisando && resultado === 'RECHAZADO';
    if (rechazado && !e.motivo.trim()) return;
    this.guardar(this.api.verificar(this.declaracion, r.tipo, verificado, rechazado ? e.motivo.trim() : verificado ? e.observaciones : '', rechazado,
      verificado && this.esComprobante(r) ? e.pago : undefined, false,
      { instancia, accion, archivoId: revisando ? e.archivoId : undefined, confirmarRetiro }), d => {
      this.recibir(d, true, clave);
      if (accion === 'AGREGAR') this.desplegados.add(clave);
      else {
        this.desplegados.delete(clave);
        const titulo = document.getElementById(`resumen-${clave}`);
        const seccion = titulo?.closest('details');
        if (seccion) seccion.open = false;
        if (accion === 'RETIRAR') document.getElementById(`resumen-${this.clave(r)}`)?.focus();
        else titulo?.focus();
      }
    }, error => {
      if (error?.error?.error?.code === 'comprobante_duplicado') e.comprobacion = { numero: e.pago.comprobante, pendiente: false, mensaje: this.textoError(error) };
      else if (revisando) e.error = this.textoError(error);
    });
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
  async abrirArchivo(a: ArchivoGestion) {
    if (!this.declaracion) return;
    const id = this.declaracion.id;
    await this.previsualizar(async () => ({ blob: await firstValueFrom(this.api.archivo(id, a.id)), nombre: a.nombre }));
  }
  archivoVinculado(r: RequisitoGestion, v?: VerificacionGestion) {
    return r.archivos.find(a => a.id === this.edicion(r, v).archivoId);
  }
  archivosVinculables(r: RequisitoGestion, v?: VerificacionGestion) {
    const actual = this.clave(r, v);
    const ocupados = new Set([undefined, ...(r.adicionales || [])].filter(otro => this.clave(r, otro) !== actual)
      .map(otro => this.edicion(r, otro).archivoId));
    return r.archivos.filter(a => !ocupados.has(a.id));
  }
  async abrirDocumentoPortal(r: RequisitoGestion) {
    const d = this.declaracion, tipo = tiposPdf[r.tipo];
    if (!d || !tipo || !r.fuenteDisponible) return;
    await this.previsualizar(async () => {
      const origen = await firstValueFrom(this.api.documentosPortal(d.id));
      if (origen.codigo !== d.codigo || `${origen.gestion}-${String(origen.mes).padStart(2, '0')}` !== d.periodo) {
        throw new Error('El documento del Portal no corresponde al trámite o periodo seleccionado.');
      }
      const datos = datosPdfPortal(origen);
      if (!this.pdf.obtenerDocumentosDisponibles(datos).some(item => item.tipo === tipo)) {
        throw new Error('El Portal no generó este documento para el periodo declarado.');
      }
      const { doc, nombreArchivo } = await this.pdf.construirDocumento(tipo, datos);
      return { blob: doc.output('blob'), nombre: nombreArchivo, generadoLocalmente: true };
    });
  }
  private async previsualizar(cargar: () => Promise<{ blob: Blob; nombre: string; generadoLocalmente?: boolean }>) {
    this.error = ''; this.visorCargando = true;
    const secuencia = ++this.visorSecuencia;
    try {
      const { blob, nombre, generadoLocalmente } = await cargar();
      if (secuencia === this.visorSecuencia && !this.destruido) this.mostrarVisor(blob, nombre, generadoLocalmente);
    } catch (e) {
      if (secuencia !== this.visorSecuencia || this.destruido) return;
      const status = (e as { status?: number }).status;
      this.error = e instanceof Error ? e.message : status === 404 ? 'Documento no disponible para este expediente.' :
        status === 403 ? 'Su sesión no tiene permiso para consultar este documento.' : this.textoError(e);
    } finally {
      if (secuencia === this.visorSecuencia) this.visorCargando = false;
    }
  }
  async abrirRecibo(complementaria = false) {
    if (!this.declaracion?.decision?.recibo) return;
    const d = this.declaracion;
    await this.previsualizar(async () => {
      const blob = await firstValueFrom(complementaria ? this.api.complementaria(d.id) : this.api.recibo(d.id));
      return { blob, nombre: `${complementaria ? d.decision?.recibo?.numeroComplementaria : d.decision?.recibo?.numero}.pdf` };
    });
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
  private mostrarVisor(blob: Blob, nombre: string, generadoLocalmente = false) {
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(blob.type)) throw new Error('Formato no compatible.');
    this.cerrarVisor();
    const url = URL.createObjectURL(blob);
    // Sólo URLs blob de un archivo autenticado o de nuestro generador oficial.
    this.visor = { url, segura: this.sanitizer.bypassSecurityTrustResourceUrl(url), nombre, mime: blob.type, generadoLocalmente };
  }
  cerrarVisor() { this.visorSecuencia++; if (this.visor) URL.revokeObjectURL(this.visor.url); this.visor = null; this.visorCargando = false; this.zoomImagen = 1; }
  errorVisor() { this.cerrarVisor(); this.error = 'No se pudo visualizar el archivo. Puede reintentar; su revisión presencial no se ha modificado.'; }
  descargar() { if (!this.visor) return; const a = document.createElement('a'); a.href = this.visor.url; a.download = this.visor.nombre; a.click(); }
  imprimir() { if (this.visor) window.open(this.visor.url, '_blank', 'noopener,noreferrer'); }
  prepararDecision(tipo: 'APROBADA' | 'RECHAZADA') {
    if (this.orientarCierre) { this.indicarPendienteCierre(); return; }
    if (!this.cierreHabilitado || (tipo === 'APROBADA' && !this.aprobarHabilitado)) return;
    this.confirmacion = tipo; this.motivo = ''; this.confirmarRevision = false; this.claveOperacion = crypto.randomUUID(); this.error = '';
  }
  confirmar() {
    if (this.confirmacion && this.orientarCierre) { this.indicarPendienteCierre(); return; }
    if (!this.declaracion || !this.confirmacion || !this.confirmarRevision || !this.cierreHabilitado || (this.confirmacion === 'APROBADA' && !this.aprobarHabilitado) || (this.confirmacion === 'RECHAZADA' && !this.motivo.trim())) return;
    this.guardando = true; this.error = '';
    this.api.decidir(this.declaracion, this.confirmacion, this.motivo.trim(), this.claveOperacion).pipe(takeUntil(this.destruir)).subscribe({ next: d => {
      this.recibir(d); this.guardando = false; this.confirmacion = null; this.actualizacion++;
      this.mensaje = d.avisoRecibo || `Declaración ${d.estado === 'APROBADA' ? 'aprobada' : 'rechazada'}. Decisión definitiva registrada.`;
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
  bs(valor: string | undefined) { return valor === undefined ? 'No registrado' : `Bs ${Number(valor).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
  private mostrarError(e: unknown) { this.error = this.textoError(e); }
  private textoError(e: unknown) { const error = e as { error?: { error?: { message?: string } } }; return error?.error?.error?.message || 'No se pudo completar la operación. Verifique la conexión y reintente.'; }
}
