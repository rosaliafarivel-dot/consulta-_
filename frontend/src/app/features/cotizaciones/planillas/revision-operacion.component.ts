import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, Output, SimpleChanges, TemplateRef } from '@angular/core';
import { checkmarkCircleOutline, closeCircleOutline, lockClosedOutline, timeOutline } from 'ionicons/icons';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { catchError, Observable, of, Subject, Subscription, switchMap, takeUntil, throwError, timer } from 'rxjs';
import { GestionPlanillasService } from './gestion-planillas.service';
import { formatoImporte } from './formato-importe';
import { ArchivoGestion, CambioComprobante, ComprobanteOperacion, DeclaracionGestion, EstadoDocumento,
  HistorialExpediente, ObligacionGestion, OperacionPlanillas, ReciboGestion, RequisitoGestion, TipoRequisito, VerificacionGestion } from './gestion-planillas.model';

interface DocumentoOperacion {
  clave: string;
  d: DeclaracionGestion;
  r: RequisitoGestion;
  v?: VerificacionGestion;
  adicional?: number;
}
interface GrupoDocumental {
  tipo: TipoRequisito;
  nombre: string;
  documentos: DocumentoOperacion[];
}
interface EdicionPago { numero: string; monto: string; fechaPago: string; evidencia: string | null; motivo: string;
  rechazando: boolean; sucio: boolean; error: string; errorArchivo: string; consultando: boolean; intentoAceptar: boolean; }
export interface VistaDocumentoOperacion {
  declaracion: DeclaracionGestion;
  archivo?: ArchivoGestion;
  comprobante?: { id: string; nombre: string };
  operacionId: string;
}
interface AccesoReciboOperacion { declaracionId: string; documento: ReciboGestion; }
const fechaCivilBolivia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' });
const normalizarNumero = (numero: string) => numero.trim().replace(/[a-z]/g, letra => letra.toUpperCase());

@Component({ standalone: false, selector: 'app-revision-operacion', templateUrl: './revision-operacion.component.html', styleUrls: ['./revision-operacion.component.scss'] })
export class RevisionOperacionComponent implements OnChanges, OnDestroy {
  private readonly sanitizador = inject(DomSanitizer);
  vistasRecibos: { titulo: string; url: string }[] = [];
  reciboActivo = 0;
  urlRecibo: SafeResourceUrl | null = null;
  cargandoRecibos = false;
  avisoPagador = '';
  historialPagador: { periodos: string[]; versiones: (import('../../../core/models/representante-pagador.model').RepresentantePagador & { actor: string })[] }[] | null = null;
  private revisionVista = '';
  private confirmacionVista = '';
  private consultaRecibos?: Subscription;
  @Input({ required: true }) id = '';
  @Input() actualizacion = 0;
  @Input({ required: true }) formularioDocumento!: TemplateRef<{ $implicit: DocumentoOperacion; habilitado: boolean }>;
  @Input({ required: true }) fichaDeclaracion!: TemplateRef<{ $implicit: DeclaracionGestion }>;
  @Input({ required: true }) estadoDocumento!: (r: RequisitoGestion, v: VerificacionGestion | undefined, d: DeclaracionGestion) => EstadoDocumento;
  @Input({ required: true }) cambiosDocumento!: (periodos: DeclaracionGestion[]) => boolean;
  @Output() volver = new EventEmitter<void>();
  @Output() cambiada = new EventEmitter<void>();
  @Output() previsualizar = new EventEmitter<VistaDocumentoOperacion>();
  @Output() recibo = new EventEmitter<AccesoReciboOperacion>();
  @Output() reciboInstitucional = new EventEmitter<{ operacionId: string; uuid: string; titulo: string }>();
  @Output() excel = new EventEmitter<AccesoReciboOperacion>();
  private readonly api = inject(GestionPlanillasService);
  private readonly destruir = new Subject<void>();
  private readonly comprobaciones = new Map<string, Subscription>();
  private consulta?: Subscription;
  private consultaHistorial?: Subscription;
  private destruido = false;
  operacion: OperacionPlanillas | null = null;
  grupos: GrupoDocumental[] = [];
  guardando = false;
  validandoArchivo = false;
  error = '';
  mensaje = '';
  cambiosRemotos = false;
  periodosDisponibles: ObligacionGestion[] | null = null;
  seleccionAjuste: string[] = [];
  confirmacion: 'APROBADA' | 'RECHAZADA' | 'OBSERVADA' | null = null;
  motivo = '';
  confirma = false;
  private claveCierre = '';
  justificaciones = new Map<string, { texto: string; modificado: boolean }>();
  readonly fichasAbiertas = new Set<string>();
  private readonly pagos = new Map<string, EdicionPago>();
  historial: HistorialExpediente | null = null;
  historialPeriodo: DeclaracionGestion | null = null;
  errorHistorial = '';
  readonly bs = formatoImporte;
  readonly iconos = { ACEPTADO: checkmarkCircleOutline, RECHAZADO: closeCircleOutline, EN_REVISION: timeOutline, bloqueo: lockClosedOutline };
  readonly etiquetas = { ACEPTADO: 'Aprobado documentalmente', RECHAZADO: 'Observado / rechazado', EN_REVISION: 'Pendiente de revisión' };

  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['id']) {
      this.consultaHistorial?.unsubscribe();
      this.operacion = null;
      this.historialPeriodo = null;
      this.historial = null;
      this.fichasAbiertas.clear();
      this.pagos.clear();
      this.comprobaciones.forEach(c => c.unsubscribe());
      this.comprobaciones.clear();
      this.justificaciones.clear();
      this.cargar();
    } else if (this.operacion?.estado === 'ABIERTA' && !this.guardando) {
      if ((this.hayBorradores || this.confirmacion || this.periodosDisponibles) && !this.operacion.revisionRecibos) this.cambiosRemotos = true;
      else this.cargar(true);
    }
  }
  ngOnDestroy() {
    this.limpiarVistaRecibos();
    this.destruido = true;
    this.consulta?.unsubscribe();
    this.comprobaciones.forEach(c => c.unsubscribe());
    this.destruir.next();
    this.destruir.complete();
  }
  get editable() {
    const op = this.operacion;
    return !!op && op.estado === 'ABIERTA' && !op.bloqueo && op.periodos.length > 0 &&
      op.periodos.every(d => d.permisos.revisar) && !this.guardando && !this.validandoArchivo && !this.destruido;
  }
  get sinPendientes() { return this.operacion?.cierre?.pendientes.length === 0; }
  get puedeVerRecibos() { return this.sinPendientes && this.operacion?.cierre?.impedimentos.length === 0; }
  get puedeAprobar() { return this.puedeVerRecibos; }
  get hayBorradores() {
    return !!(this.operacion && this.cambiosDocumento(this.operacion.periodos)) ||
      [...this.pagos.values()].some(e => e.sucio || e.rechazando) ||
      [...this.justificaciones.values()].some(e => e.modificado);
  }
  get evidencias() {
    const op = this.operacion;
    if (!op) return [];
    return op.evidencias.reduce<{ d: DeclaracionGestion; a: ArchivoGestion }[]>((lista, e) => {
      const d = op.periodos.find(d => d.id === e.declaracionId);
      if (d) lista.push({ d, a: e.archivo });
      return lista;
    }, []);
  }
  get diferencia() {
    const f = this.operacion?.financiera;
    if (!f) return '';
    if (!f.registrados) return 'Pendiente de ingreso de comprobantes';
    if (f.diferencia.startsWith('-')) return `Importe excedente de ${this.bs(f.diferencia.slice(1))}. Verifique los comprobantes registrados.`;
    if (f.diferencia !== '0.00') return `Saldo faltante de ${this.bs(f.diferencia)}. Los comprobantes aceptados no cubren el total.`;
    return f.pendientes ? 'Importe cubierto, con comprobantes pendientes de revisión' : 'Importe conciliado';
  }
  periodo(valor: string) {
    const fecha = new Date(valor + '-01T12:00:00Z');
    return new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(fecha);
  }
  cargar(silencioso = false) {
    if (!this.id || this.guardando || this.validandoArchivo) return;
    this.consulta?.unsubscribe();
    if (!silencioso) this.error = '';
    this.consulta = this.api.operacion(this.id).pipe(takeUntil(this.destruir)).subscribe({
      next: op => { this.recibir(op); this.cambiosRemotos = false; },
      error: e => { this.error = this.textoError(e); },
    });
  }
  private recibir(op: OperacionPlanillas) {
    const anterior = this.operacion;
    const cambioPagador = anterior?.id === op.id && JSON.stringify(anterior.representantes) !== JSON.stringify(op.representantes);
    const renovarVista = anterior?.id === op.id && this.vistasRecibos.length > 0 && this.revisionVista !== op.revisionRecibos;
    if (anterior?.id !== op.id || this.revisionVista && this.revisionVista !== op.revisionRecibos) {
      this.limpiarVistaRecibos();
      if (this.confirmacion === 'APROBADA') this.confirma = false;
    }
    if (cambioPagador) this.avisoPagador = 'La empresa actualizó la designación del representante/pagador.';
    if (cambioPagador || anterior?.id !== op.id) this.historialPagador = null;
    this.operacion = op;
    const grupos = new Map<TipoRequisito, GrupoDocumental>();
    for (const d of op.periodos) {
      const razon = this.justificaciones.get(d.id);
      if (!razon?.modificado) this.justificaciones.set(d.id, { texto: d.justificacionExcepcional || '', modificado: false });
      for (const r of d.requisitos.filter(r => r.tipo !== 'PAGO')) {
        if (!grupos.has(r.tipo)) grupos.set(r.tipo, { tipo: r.tipo, nombre: r.nombre, documentos: [] });
        const grupo = grupos.get(r.tipo)!;
        const documentos = [undefined, ...(r.adicionales || [])];
        for (const v of documentos) {
          const clave = `${d.id}:${r.tipo}:${v?.instancia || 'principal'}`;
          grupo.documentos.push({ clave, d, r, v, adicional: v ? (r.adicionales || []).indexOf(v) + 2 : undefined });
        }
      }
    }
    this.grupos = [...grupos.values()];
    for (const c of op.comprobantes) {
      const edicion = this.pagos.get(c.id);
      if (!edicion?.sucio && !edicion?.rechazando) this.pagos.set(c.id, { numero: c.numero || '', monto: c.monto || '', fechaPago: c.fechaPago || '',
        evidencia: c.evidencia, motivo: c.motivo || '', rechazando: false, sucio: false, error: '', errorArchivo: '', consultando: false, intentoAceptar: false });
    }
    for (const clave of this.pagos.keys()) if (!op.comprobantes.some(c => c.id === clave)) this.pagos.delete(clave);
    for (const clave of this.justificaciones.keys()) if (!op.periodos.some(d => d.id === clave)) this.justificaciones.delete(clave);
    if (renovarVista && this.puedeVerRecibos && !this.hayBorradores) this.previsualizarRecibos();
    else if (op.revisionRecibos && this.puedeVerRecibos && !this.hayBorradores && !this.vistasRecibos.length && !this.cargandoRecibos) this.previsualizarRecibos();
  }
  private limpiarVistaRecibos(): void {
    this.consultaRecibos?.unsubscribe();
    this.vistasRecibos.forEach(v => URL.revokeObjectURL(v.url));
    this.vistasRecibos = [];
    this.urlRecibo = null;
    this.revisionVista = '';
    this.confirmacionVista = '';
    this.cargandoRecibos = false;
  }
  seleccionarRecibo(indice: number): void {
    const vista = this.vistasRecibos[indice];
    if (!vista) return;
    this.reciboActivo = indice;
    this.urlRecibo = this.sanitizador.bypassSecurityTrustResourceUrl(vista.url + '#toolbar=0&view=FitH');
  }
  previsualizarRecibos(): void {
    const op = this.operacion;
    if (!op || !this.puedeVerRecibos || this.hayBorradores || this.cargandoRecibos) return;
    this.limpiarVistaRecibos();
    this.cargandoRecibos = true;
    this.error = '';
    this.consultaRecibos = this.api.vistaRecibos(op).pipe(takeUntil(this.destruir)).subscribe({
      next: vista => {
        this.cargandoRecibos = false;
        if (this.operacion?.id !== op.id || this.operacion.revisionRecibos !== vista.revision) return;
        this.revisionVista = vista.revision;
        this.confirmacionVista = vista.confirmacion;
        this.vistasRecibos = vista.archivos.map(a => {
          const bytes = Uint8Array.from(atob(a.pdf), c => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
          return { titulo: a.titulo, url };
        });
        this.seleccionarRecibo(Math.min(this.reciboActivo, this.vistasRecibos.length - 1));
      },
      error: e => { this.cargandoRecibos = false; this.error = this.textoError(e); },
    });
  }
  previsualizarReciboInstitucional(uuid: string, titulo: string): void {
    if (!this.operacion) return;
    this.reciboInstitucional.emit({ operacionId: this.operacion.id, uuid, titulo });
  }
  descargarReciboInstitucional(uuid: string, tipo: string): void {
    if (!this.operacion) return;
    this.api.reciboInstitucional(this.operacion.id, uuid).pipe(takeUntil(this.destruir)).subscribe({
      next: pdf => {
        const url = URL.createObjectURL(pdf);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = tipo.toLowerCase() + '.pdf';
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: e => this.error = this.textoError(e),
    });
  }
  consultarHistorialPagador(): void {
    const id = this.operacion?.id;
    if (!id) return;
    this.api.historialPagadores(id).pipe(takeUntil(this.destruir)).subscribe({
      next: historial => { if (this.operacion?.id === id) this.historialPagador = historial; },
      error: e => this.error = this.textoError(e),
    });
  }
  idDocumento(_i: number, d: DocumentoOperacion) { return d.clave; }
  idGrupo(_i: number, g: GrupoDocumental) { return g.tipo; }
  idPeriodo(_i: number, d: DeclaracionGestion) { return d.id; }
  idPago(_i: number, c: ComprobanteOperacion) { return c.id; }
  private aplica(doc: DocumentoOperacion) { return doc.r.aplica || !!doc.v; }
  estadoDe(doc: DocumentoOperacion) { return this.estadoDocumento(doc.r, doc.v, doc.d); }
  contarAplicables(g: GrupoDocumental) { return g.documentos.filter(doc => this.aplica(doc)).length; }
  contarRevisados(g: GrupoDocumental) { return g.documentos.filter(doc => this.aplica(doc) && this.estadoDe(doc) !== 'EN_REVISION').length; }
  get progresoDocumental() {
    const progreso = { total: 0, revisados: 0, aceptados: 0, rechazados: 0, pendientes: 0, porcentaje: 0 };
    for (const g of this.grupos) {
      for (const doc of g.documentos) {
        if (!this.aplica(doc)) continue;
        progreso.total++;
        const estado = this.estadoDe(doc);
        if (estado === 'ACEPTADO') progreso.aceptados++;
        else if (estado === 'RECHAZADO') progreso.rechazados++;
        else progreso.pendientes++;
      }
    }
    progreso.revisados = progreso.aceptados + progreso.rechazados;
    if (progreso.total) progreso.porcentaje = Math.floor((progreso.revisados * 100) / progreso.total);
    return progreso;
  }
  abrirRecibo(documento: ReciboGestion, excel = false) {
    const declaracionId = this.operacion?.periodos[0]?.id;
    if (declaracionId) (excel ? this.excel : this.recibo).emit({ declaracionId, documento });
  }
  alternarFicha(d: DeclaracionGestion, evento: Event) {
    if ((evento.currentTarget as HTMLDetailsElement).open) this.fichasAbiertas.add(d.id);
    else this.fichasAbiertas.delete(d.id);
  }
  editarPago(c: ComprobanteOperacion) { return this.pagos.get(c.id)!; }
  numerosConciliacion() {
    const numeros: string[] = [];
    for (const c of this.operacion?.comprobantes || []) {
      const propios = new Set([c.numero, this.pagos.get(c.id)?.numero].filter((n): n is string => !!n).map(normalizarNumero));
      numeros.push(...propios);
    }
    return numeros;
  }
  abrirRechazoPago(c: ComprobanteOperacion, seccion: HTMLDetailsElement) {
    this.editarPago(c).rechazando = true;
    requestAnimationFrame(() => seccion.querySelector('textarea')?.focus());
  }
  verEvidencia(c: ComprobanteOperacion, edicion: EdicionPago) {
    if (c.adjunto && c.adjunto.id === edicion.evidencia && this.operacion) {
      this.previsualizar.emit({ declaracion: this.operacion.periodos[0], operacionId: this.id, comprobante: { id: c.id, nombre: c.adjunto.nombre } });
      return;
    }
    const referencia = this.evidencias.find(({ a }) => a.id === edicion.evidencia);
    if (referencia) this.previsualizar.emit({ declaracion: referencia.d, archivo: referencia.a, operacionId: this.id });
  }
  async adjuntar(c: ComprobanteOperacion, evento: Event) {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    const op = this.operacion;
    if (!op || !this.editable || !archivo) return;
    const e = this.editarPago(c);
    e.errorArchivo = '';
    if (!archivo.size || archivo.size > 15 * 1024 * 1024) {
      e.errorArchivo = 'Seleccione un PDF, PNG o JPEG legible de hasta 15 MB.';
      return;
    }
    this.validandoArchivo = true;
    try {
      const bytes = new Uint8Array(await archivo.slice(0, 8).arrayBuffer());
      const pdf = new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
      const png = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b);
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      if (!pdf && !png && !jpeg) throw new Error();
    } catch {
      e.errorArchivo = 'El archivo no se puede leer como PDF, PNG o JPEG. Seleccione otra copia.';
      return;
    } finally {
      this.validandoArchivo = false;
    }
    if (op !== this.operacion || !this.editable) return;
    this.guardar(this.api.adjuntarEvidencia(op, c.id, archivo), guardada => {
      e.evidencia = guardada.comprobantes.find(p => p.id === c.id)?.evidencia || null;
      e.rechazando = false;
    }, () => {
      e.errorArchivo = this.error;
      this.error = '';
    });
  }
  guardarDocumental(peticion: Observable<DeclaracionGestion>, despues: () => void, alFallar: (error: unknown) => void) {
    this.guardar(peticion.pipe(switchMap(() => this.api.operacion(this.id))), despues, alFallar);
  }
  alternarCaso(d: DeclaracionGestion, evento: Event) {
    const control = evento.target as HTMLInputElement;
    const activar = control.checked;
    control.checked = !!d.excepcional;
    this.caso(d, activar);
  }
  caso(d: DeclaracionGestion, activo: boolean) {
    if (!this.editable) return;
    const razon = this.justificaciones.get(d.id)!;
    if (activo && d.excepcional && !razon.texto.trim()) return;
    const archivar = !activo && (!!d.justificacionExcepcional || d.requisitos.some(r => r.adicionales?.length));
    if (archivar && !window.confirm('¿Volver al flujo ordinario? Se archivará la justificación y cualquier registro adicional vacío.')) return;
    this.guardar(this.api.casoExcepcional(d, activo, activo ? razon.texto.trim() : '', archivar, this.id)
      .pipe(switchMap(() => this.api.operacion(this.id))), () => this.justificaciones.delete(d.id));
  }
  comprobar(c: ComprobanteOperacion) {
    const op = this.operacion, e = this.editarPago(c);
    this.comprobaciones.get(c.id)?.unsubscribe();
    e.error = '';
    e.consultando = false;
    if (!op || !e.numero.trim()) return;
    const numero = e.numero.trim();
    const otros = op.comprobantes.filter(p => p.id !== c.id).map(p => [p.numero, this.editarPago(p).numero]);
    if (otros.some(valores => valores.some(valor => valor && normalizarNumero(valor) === normalizarNumero(numero)))) {
      e.error = 'El número ya está registrado en esta revisión. No se puede contabilizar dos veces.';
      return;
    }
    e.consultando = true;
    this.comprobaciones.set(c.id, timer(300).pipe(switchMap(() => this.api.comprobarOperacion(op, c.id, numero)), takeUntil(this.destruir)).subscribe({
      next: () => { e.consultando = false; },
      error: error => { e.error = this.textoError(error); e.consultando = false; },
    }));
  }
  fechaPresencial(c: ComprobanteOperacion) {
    const reloj = this.operacion?.periodos[0]?.parametrosPago?.fechaServidor;
    return c.fechaPresencial || fechaCivilBolivia.format(reloj ? new Date(reloj) : new Date());
  }
  errorNumeroPago(e: EdicionPago) {
    return e.error || (e.intentoAceptar && (!e.numero.trim() || e.numero.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(e.numero.trim()))
      ? 'Indique un número de comprobante válido de hasta 120 caracteres.' : '');
  }
  errorImportePago(e: EdicionPago) {
    return e.intentoAceptar && (!/^\d{1,12}(\.\d{1,2})?$/.test(e.monto) || Number(e.monto) <= 0)
      ? 'Indique un importe mayor que cero, con hasta dos decimales.' : '';
  }
  errorFechaPago(c: ComprobanteOperacion, e: EdicionPago) {
    if (!e.intentoAceptar) return '';
    if (!e.fechaPago) return 'Indique la fecha del depósito.';
    return e.fechaPago > this.fechaPresencial(c) ? 'La fecha debe ser igual o anterior a la presentación presencial.' : '';
  }
  errorEvidenciaPago(c: ComprobanteOperacion, id: string | null) {
    if (!id) return '';
    if (id !== c.adjunto?.id && !this.operacion?.evidencias.some(e => e.archivo.id === id)) {
      return 'El archivo no pertenece a los periodos seleccionados.';
    }
    return this.operacion?.comprobantes.some(p => p.id !== c.id && p.estado !== 'RECHAZADO' && p.evidencia === id)
      ? 'El archivo ya está vinculado a otro comprobante de esta revisión.' : '';
  }
  pago(accion: CambioComprobante['accion'], c?: ComprobanteOperacion, seccion?: HTMLDetailsElement) {
    const op = this.operacion;
    if (!op || !this.editable) return;
    if (!c) { this.guardar(this.api.comprobanteOperacion(op, { accion })); return; }
    const e = this.editarPago(c);
    if (accion === 'RETIRAR' && !window.confirm('¿Retirar el comprobante? Si se guardó un número, conservará su reserva histórica.')) return;
    if (accion === 'RECHAZAR' && !e.motivo.trim()) return;
    if ((accion === 'ACEPTAR' || accion === 'BORRADOR') && this.errorEvidenciaPago(c, e.evidencia)) return;
    if (accion === 'ACEPTAR') {
      e.intentoAceptar = true;
      if (this.errorNumeroPago(e) || this.errorImportePago(e) || this.errorFechaPago(c, e) || e.consultando) {
        requestAnimationFrame(() => seccion?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
        return;
      }
    }
    this.guardar(this.api.comprobanteOperacion(op, { accion, id: c.id, numero: e.numero, monto: e.monto, fechaPago: e.fechaPago,
      motivo: e.motivo.trim(), evidencia: e.evidencia }), () => {
      this.pagos.delete(c.id);
      if (seccion && accion !== 'BORRADOR') { seccion.open = false; seccion.querySelector('summary')?.focus(); }
    });
  }
  ajustar() {
    const op = this.operacion;
    if (!op || op.estado !== 'ABIERTA' || this.guardando) return;
    this.error = '';
    this.api.seleccion(op.empresaId, []).pipe(takeUntil(this.destruir)).subscribe({
      next: s => { this.periodosDisponibles = s.filas; this.seleccionAjuste = op.periodos.map(d => d.id); },
      error: e => { this.error = this.textoError(e); },
    });
  }
  ajusteBloqueado(o: ObligacionGestion) {
    if (!o.elegible || !o.declaracionId) return true;
    if (this.seleccionAjuste.includes(o.declaracionId)) return false;
    return (this.periodosDisponibles || []).some(p => p.periodo < o.periodo && !this.seleccionAjuste.includes(p.declaracionId || ''));
  }
  alternarAjuste(o: ObligacionGestion, evento: Event) {
    const input = evento.target as HTMLInputElement;
    const id = o.declaracionId;
    if (!id || this.ajusteBloqueado(o)) { input.checked = false; return; }
    const indice = this.seleccionAjuste.indexOf(id);
    if (indice >= 0) {
      if (indice < this.seleccionAjuste.length - 1 && !window.confirm(`¿Retirar ${o.periodo} y todos los periodos posteriores?`)) { input.checked = true; return; }
      this.seleccionAjuste = this.seleccionAjuste.slice(0, indice);
    } else this.seleccionAjuste = [...this.seleccionAjuste, id];
  }
  guardarAjuste() {
    const op = this.operacion;
    if (!op || this.guardando) return;
    const archivar = !!op.comprobantes.length;
    if ((archivar || !this.seleccionAjuste.length || this.hayBorradores) &&
        !window.confirm('¿Confirmar el cambio de periodos? Se archivarán los comprobantes. Sus números conservarán la reserva histórica.')) return;
    this.guardar(this.api.ajustarOperacion(op, this.seleccionAjuste, archivar), () => {
      this.periodosDisponibles = null;
      this.pagos.clear();
    });
  }
  preparar(tipo: 'APROBADA' | 'RECHAZADA' | 'OBSERVADA') {
    if (!this.editable || !this.sinPendientes || this.hayBorradores || (tipo === 'APROBADA' && !this.puedeAprobar)) return;
    this.confirmacion = tipo;
    this.motivo = '';
    this.confirma = false;
    this.claveCierre = crypto.randomUUID();
    this.error = '';
  }
  decidir() {
    const op = this.operacion, tipo = this.confirmacion;
    if (!op || !tipo || !this.confirma || !this.editable || !this.sinPendientes || this.hayBorradores ||
        (tipo === 'APROBADA' ? !this.puedeAprobar : !this.motivo.trim())) return;
    const confirmacion = tipo === 'APROBADA' && this.confirmacionVista && this.revisionVista === op.revisionRecibos
      ? this.confirmacionVista
      : undefined;
    const peticion = this.api.decidirOperacion(op, tipo, this.motivo.trim(), this.claveCierre, confirmacion).pipe(
      catchError((error: { status?: number }) => error.status !== 409 ? throwError(() => error) :
        this.api.operacion(op.id).pipe(switchMap(actual => actual.estado === 'ABIERTA' ? throwError(() => error) : of(actual))))
    );
    this.guardar(peticion, guardada => {
      this.confirmacion = null;
      if (guardada.recibo) requestAnimationFrame(() => document.getElementById('recibo-oficial-operacion')?.focus());
    }, undefined, guardada =>
      guardada.recibo ? 'Recibo oficial disponible.' : 'Decisión institucional registrada.');
  }
  abrirHistorial(d: DeclaracionGestion, pagina = 1) {
    this.consultaHistorial?.unsubscribe();
    this.historialPeriodo = d;
    this.errorHistorial = '';
    this.consultaHistorial = this.api.historial(d.id, pagina).pipe(takeUntil(this.destruir)).subscribe({
      next: h => { this.historial = h; },
      error: e => { this.errorHistorial = this.textoError(e); },
    });
  }
  private guardar(peticion: Observable<OperacionPlanillas>, despues?: (op: OperacionPlanillas) => void,
    alFallar?: (error: unknown) => void, mensaje = (_op: OperacionPlanillas) => 'Cambios guardados.') {
    this.consulta?.unsubscribe();
    this.guardando = true;
    this.error = '';
    this.mensaje = '';
    peticion.pipe(takeUntil(this.destruir)).subscribe({
      next: op => {
        despues?.(op);
        this.recibir(op);
        this.guardando = false;
        this.mensaje = mensaje(op);
        if (this.historialPeriodo) this.abrirHistorial(this.historialPeriodo);
        this.cambiada.emit();
      },
      error: e => { this.error = this.textoError(e); this.guardando = false; alFallar?.(e); },
    });
  }
  private textoError(e: { error?: { error?: { message?: string } } }) {
    return e.error?.error?.message || 'No se pudo completar la consulta. Revise la conexión e intente nuevamente.';
  }
}
