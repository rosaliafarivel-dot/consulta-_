import { Component, HostListener, ElementRef, EventEmitter, Output, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, switchMap, timer } from 'rxjs';
import { AlertController } from '@ionic/angular';
import {
  Baja, CatalogoBajas, CausalBaja, Paciente, VencimientoEdad, Vencimientos,
} from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';

type Vista = 'listado' | 'nueva' | 'detalle' | 'vencimientos';

/**
 * Bajas: la desvinculación de un titular o la exclusión de un beneficiario.
 *
 * La pantalla tiene tres caras: el registro del trámite con sus requisitos, el
 * historial de lo tramitado, y la bandeja de hijos que superaron el límite de
 * edad — que lista, pero no da de baja a nadie sola.
 */
@Component({
  standalone: false,
  selector: 'app-bajas',
  templateUrl: './bajas.page.html',
  styleUrls: ['./bajas.page.scss'],
})
export class BajasPage implements OnInit, OnDestroy {
  @Output() derechosModificados = new EventEmitter<void>();
  vista: Vista = 'listado';
  cargando = false;
  guardando = false;

  catalogo: CatalogoBajas | null = null;
  bajas: Baja[] = [];
  cargandoListado = false;
  readonly bajasPorPagina = 10;
  paginaBajas = 1;
  errorListado = false;
  private consultaListado?: Subscription;
  @ViewChild('tablaBajas') private tablaBajas?: ElementRef<HTMLDivElement>;
  seleccionada: Baja | null = null;
  vencimientos: Vencimientos = { vencidos: [], porVencer: [] };
  private bandejaCompleta: Vencimientos = { vencidos: [], porVencer: [] };
  filtroVencimientos = '';
  filtrarVencimientos(valor: string, reiniciar = true): void {
    this.filtroVencimientos = valor;
    const palabras = valor.trim().toLocaleLowerCase().split(/\s+/);
    const coincide = (v: VencimientoEdad) => palabras.every(p => [v.beneficiario, v.numeroDocumento, v.matricula].join(' ').toLocaleLowerCase().includes(p));
    this.vencimientos = { vencidos: this.bandejaCompleta.vencidos.filter(coincide), porVencer: this.bandejaCompleta.porVencer.filter(coincide) };
    if (reiniciar) this.paginasVencimientos = { vencidos: 1, porVencer: 1 };
  }
  readonly vencimientosPorPagina = 20;
  paginasVencimientos: Record<keyof Vencimientos, number> = { vencidos: 1, porVencer: 1 };

  filtroEstado = '';
  filtroTipo = '';
  termino = '';

  // ── Formulario de alta ──────────────────────────────────────────────
  persona: Paciente | null = null;
  resultados: Paciente[] = [];
  buscando = false;
  errorBusquedaPersona = false;
  busquedaPersonaRealizada = false;
  private consultaPersona?: Subscription;
  terminoPersona = '';

  causal = '';
  causalDetalle = '';
  fechaHechoGenerador = this.hoy();
  fechaPresentacion = this.hoy();
  mesesCotizados: number | null = null;
  observacion = '';
  /** Tipos de documento marcados como presentados, con su número si lo tiene. */
  presentados: Record<string, { marcado: boolean; numero: string }> = {};

  origenConsultaExterna = false;

  constructor(
    private padron: PadronService,
    private toast: ToastService,
    private alertas: AlertController,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.padron.catalogoBajas().subscribe({
      next: c => { this.catalogo = c; },
      error: () => this.toast.error('No se pudo cargar el catálogo de bajas'),
    });
    this.cargar();
    const personaId = Number(this.route.snapshot.queryParamMap.get('personaId'));
    this.origenConsultaExterna = this.route.snapshot.queryParamMap.get('origen') === 'consulta-externa';
    if (this.origenConsultaExterna && Number.isSafeInteger(personaId) && personaId > 0) {
      this.abrirDesvinculacionDesdeConsulta(personaId);
    }
  }

  ngOnDestroy(): void {
    this.consultaListado?.unsubscribe();
    this.consultaPersona?.unsubscribe();
  }

  hoy(): string {
    return new Date().toISOString().slice(0, 10);
  }

  // ── Listado ─────────────────────────────────────────────────────────

  cargar(): void {
    this.consultaListado?.unsubscribe();
    this.cargandoListado = true;
    this.errorListado = false;
    this.consultaListado = this.padron.listarBajas({
      estado: this.filtroEstado, tipo: this.filtroTipo, q: this.termino,
    }).subscribe({
      next: lista => {
        this.bajas = lista;
        this.paginaBajas = Math.min(this.paginaBajas, Math.max(1, Math.ceil(lista.length / this.bajasPorPagina)));
        this.cargandoListado = false;
      },
      error: () => { this.cargandoListado = false; this.errorListado = true; },
    });
  }

  filtrar(termino = this.termino): void {
    this.termino = termino;
    this.cambiarPaginaBajas(1);
    this.cargar();
  }

  get bajasEnPagina(): Baja[] {
    const inicio = (this.paginaBajas - 1) * this.bajasPorPagina;
    return this.bajas.slice(inicio, inicio + this.bajasPorPagina);
  }

  cambiarPaginaBajas(pagina: number): void {
    this.paginaBajas = pagina;
    if (this.tablaBajas) this.tablaBajas.nativeElement.scrollTop = 0;
  }

  verDetalle(b: Baja): void {
    this.seleccionada = b;
    this.vista = 'detalle';
  }

  estadoBaja(estado: string): string {
    if (estado === 'PENDIENTE') return 'Pendiente de validación';
    if (estado === 'ANULADA') return 'Rechazada / anulada';
    return 'Registrada';
  }

  claseEstadoBaja(estado: string): string {
    return estado === 'PENDIENTE' ? 'etiqueta-pendiente' : estado === 'ANULADA' ? 'etiqueta-anulada' : 'etiqueta-registrada';
  }

  documentoRegistrado(baja: Baja, tipo: string): boolean {
    return baja.documentos.some(documento => documento.dcr_tipo_documento === tipo);
  }

  volver(): void {
    this.consultaPersona?.unsubscribe();
    if (this.vista === 'nueva' && this.origenConsultaExterna) {
      this.router.navigate(['/consulta-externa/consulta']);
      return;
    }
    this.vista = 'listado';
    this.seleccionada = null;
  }

  /** Abre el alta iniciada desde la consulta con el titular ya identificado. */
  private abrirDesvinculacionDesdeConsulta(personaId: number): void {
    this.vista = 'nueva';
    this.causal = '';
    this.causalDetalle = '';
    this.fechaHechoGenerador = this.hoy();
    this.fechaPresentacion = this.hoy();
    this.mesesCotizados = null;
    this.observacion = '';
    this.presentados = {};
    this.padron.obtenerPaciente(personaId).subscribe({
      next: paciente => {
        this.persona = { ...paciente, tiposBaja: paciente.rol ? [paciente.rol] : [] };
        if (!paciente.rol) {
          this.toast.advertencia('La persona no tiene una afiliación o vínculo vigente para registrar una baja.');
          this.volver();
        }
      },
      error: err => {
        this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar al titular desde Consulta Externa.');
        this.volver();
      },
    });
  }

  // ── Bandeja de vencimientos ─────────────────────────────────────────

  @HostListener('window:focus')
  actualizarAlVolver(): void {
    if (this.vista === 'vencimientos' && !this.cargando && !this.guardando && !this.ampliacion) this.verVencimientos();
  }

  verVencimientos(): void {
    if (this.vista !== 'vencimientos') {
      this.filtroVencimientos = '';
      this.paginasVencimientos = { vencidos: 1, porVencer: 1 };
    }
    this.vista = 'vencimientos';
    this.cargando = true;
    this.padron.vencimientosPorEdad().subscribe({
      next: vencimientos => {
        this.bandejaCompleta = vencimientos;
        this.filtrarVencimientos(this.filtroVencimientos, false);
        this.paginasVencimientos.vencidos = this.paginaVencimientosValida('vencidos', this.paginasVencimientos.vencidos);
        this.paginasVencimientos.porVencer = this.paginaVencimientosValida('porVencer', this.paginasVencimientos.porVencer);
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.toast.error('No se pudieron cargar los vencimientos'); },
    });
  }

  vencimientosEnPagina(grupo: keyof Vencimientos): VencimientoEdad[] {
    const inicio = (this.paginasVencimientos[grupo] - 1) * this.vencimientosPorPagina;
    return this.vencimientos[grupo].slice(inicio, inicio + this.vencimientosPorPagina);
  }

  cambiarPaginaVencimientos(grupo: keyof Vencimientos, pagina: number, encabezado: HTMLElement): void {
    this.paginasVencimientos[grupo] = this.paginaVencimientosValida(grupo, pagina);
    encabezado.focus({ preventScroll: true });
    encabezado.scrollIntoView({ block: 'start' });
  }

  private paginaVencimientosValida(grupo: keyof Vencimientos, pagina: number): number {
    const ultimaPagina = Math.max(1, Math.ceil(this.vencimientos[grupo].length / this.vencimientosPorPagina));
    return Math.min(Math.max(pagina, 1), ultimaPagina);
  }

  ampliacion: VencimientoEdad | null = null;
  institucion = 'INSTITUTO';
  tipoRespaldo = 'CERTIFICADO';
  notaAmpliacion = '';
  respaldo: File | null = null;
  prorrogar(v: VencimientoEdad): void {
    this.ampliacion = v;
    this.institucion = 'INSTITUTO';
    this.tipoRespaldo = 'CERTIFICADO';
    this.notaAmpliacion = '';
    this.respaldo = null;
  }
  elegirRespaldo(event: Event): void {
    this.respaldo = (event.target as HTMLInputElement).files?.[0] ?? null;
  }
  guardarAmpliacion(): void {
    if (!this.ampliacion || !this.respaldo || this.guardando) return;
    this.guardando = true;
    this.padron.ampliarPrestaciones(this.ampliacion.rlf_id, this.institucion, this.tipoRespaldo, this.notaAmpliacion, this.respaldo).subscribe({
      next: () => { this.guardando = false; this.ampliacion = null; this.derechosModificados.emit(); this.toast.exito('Ampliación registrada'); this.verVencimientos(); },
      error: err => { this.guardando = false; this.toast.error(this.mensaje(err)); },
    });
  }

  // ── Alta ────────────────────────────────────────────────────────────

  abrirBusquedaPersona(): void {
    if (!this.buscando && !this.busquedaPersonaRealizada) this.buscarPersona(this.terminoPersona);
  }

  buscarPersona(termino: string): void {
    this.consultaPersona?.unsubscribe();
    this.terminoPersona = termino;
    this.resultados = [];
    this.errorBusquedaPersona = false;
    this.busquedaPersonaRealizada = false;
    this.buscando = true;
    this.consultaPersona = timer(250).pipe(
      switchMap(() => this.padron.buscarPacientes({ q: termino.trim() || undefined, paraBaja: true, limit: 5 }))
    ).subscribe({
      next: pagina => {
        this.resultados = pagina.items.slice(0, 5);
        this.busquedaPersonaRealizada = true;
        this.buscando = false;
      },
      error: () => { this.buscando = false; this.errorBusquedaPersona = true; },
    });
  }

  elegirPersona(p: Paciente): void {
    this.persona = p;
    if (!this.causalElegida) {
      this.causal = '';
      this.alCambiarCausal();
    }
    this.reiniciarBusquedaPersona();
  }

  cambiarPersona(): void {
    this.persona = null;
    this.buscarPersona('');
  }

  private reiniciarBusquedaPersona(): void {
    this.consultaPersona?.unsubscribe();
    this.resultados = [];
    this.terminoPersona = '';
    this.buscando = false;
    this.errorBusquedaPersona = false;
    this.busquedaPersonaRealizada = false;
  }

  get causalElegida(): CausalBaja | null {
    return this.causalesDisponibles.find(c => c.valor === this.causal) ?? null;
  }

  get causalesDisponibles(): CausalBaja[] {
    return (this.catalogo?.causales ?? []).filter(c => this.persona?.tiposBaja?.includes(c.tipo));
  }

  /** Cambiar de causal cambia los documentos que se piden: se reinicia la lista. */
  alCambiarCausal(): void {
    this.presentados = {};
    (this.causalElegida?.documentos ?? []).forEach(tipo => {
      this.presentados[tipo] = { marcado: false, numero: '' };
    });
    if (!this.causalElegida?.exigeDetalle) this.causalDetalle = '';
  }

  esObligatorio(tipo: string): boolean {
    return (this.causalElegida?.obligatorios ?? []).includes(tipo);
  }

  /** Obligatorios que todavía no se marcaron; el servidor los vuelve a comprobar. */
  get faltantes(): string[] {
    return (this.causalElegida?.obligatorios ?? [])
      .filter(t => !this.presentados[t]?.marcado);
  }

  get esDeTitular(): boolean {
    return this.causalElegida?.tipo === 'TITULAR';
  }

  /** Si los meses declarados alcanzan, se anuncia la cesantía antes de guardar. */
  get habraCesantia(): boolean {
    if (!this.esDeTitular || !this.catalogo || this.mesesCotizados === null) return false;
    return Number(this.mesesCotizados) >= this.catalogo.mesesCotizadosMinimos;
  }

  get diasDesdeElHecho(): number {
    const ms = new Date(this.fechaPresentacion).getTime() - new Date(this.fechaHechoGenerador).getTime();
    return Math.round(ms / 86400000);
  }

  get fueraDePlazo(): boolean {
    return !!this.catalogo && this.esDeTitular && this.diasDesdeElHecho > this.catalogo.plazoReporteDias;
  }

  get formValido(): boolean {
    return !!this.persona && !!this.causalElegida && !!this.fechaHechoGenerador
      && !this.faltantes.length
      && (!this.causalElegida?.exigeDetalle || !!this.causalDetalle.trim());
  }

  registrar(): void {
    if (this.guardando) return;
    if (!this.formValido) {
      this.toast.advertencia('Faltan datos o documentos obligatorios');
      return;
    }
    this.guardando = true;
    this.padron.solicitarValidacionBaja({
      personaId: this.persona!.id,
      causal: this.causal,
      causalDetalle: this.causalDetalle || null,
      fechaHechoGenerador: this.fechaHechoGenerador,
      fechaPresentacion: this.fechaPresentacion,
      mesesCotizados: this.mesesCotizados,
      observacion: this.observacion || null,
      documentos: Object.entries(this.presentados)
        .filter(([, v]) => v.marcado)
        .map(([tipoDocumento, v]) => ({ tipoDocumento, numeroDocumento: v.numero || null })),
    }).subscribe({
      next: baja => {
        this.guardando = false;
        this.toast.exito('Solicitud enviada a Vigencia de Derechos para su validación.');
        this.seleccionada = baja;
        this.vista = 'detalle';
        this.cargar();
      },
      error: err => { this.guardando = false; this.toast.error(this.mensaje(err)); },
    });
  }

  async validarSolicitud(b: Baja): Promise<void> {
    if (this.guardando || b.baj_estado !== 'PENDIENTE') return;
    const alerta = await this.alertas.create({
      header: 'Validar desvinculación',
      message: 'Al validar, se cerrará la afiliación en la fecha declarada y se actualizará la vigencia del grupo familiar. Confirma que los respaldos fueron revisados.',
      buttons: [
        { text: 'Revisar después', role: 'cancel' },
        { text: 'Validar y aplicar', role: 'destructive', handler: () => this.confirmarValidacion(b) },
      ],
    });
    await alerta.present();
  }

  private confirmarValidacion(b: Baja): void {
    this.guardando = true;
    this.padron.validarSolicitudBaja(b.baj_id).subscribe({
      next: actualizada => {
        this.guardando = false;
        this.derechosModificados.emit();
        this.seleccionada = actualizada;
        this.vista = 'detalle';
        this.toast.exito('Desvinculación validada y aplicada.');
        this.cargar();
      },
      error: err => { this.guardando = false; this.toast.error(this.mensaje(err)); },
    });
  }

  async anular(b: Baja): Promise<void> {
    if (this.guardando) return;
    const alerta = await this.alertas.create({
      header: b.baj_estado === 'PENDIENTE' ? 'Rechazar solicitud' : 'Anular baja',
      message: b.baj_estado === 'PENDIENTE'
        ? 'La solicitud se rechazará y no cambiará la afiliación ni los derechos vigentes.'
        : b.baj_tipo === 'TITULAR'
        ? 'Se reabrirá la afiliación y los vínculos de los beneficiarios dados de baja con ella.'
        : 'Se reabrirá el vínculo del beneficiario.',
      inputs: [{ name: 'motivo', type: 'textarea', placeholder: b.baj_estado === 'PENDIENTE' ? 'Motivo del rechazo' : 'Motivo de la anulación', attributes: { 'aria-label': b.baj_estado === 'PENDIENTE' ? 'Motivo del rechazo' : 'Motivo de la anulación' } }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: b.baj_estado === 'PENDIENTE' ? 'Rechazar solicitud' : 'Anular baja', role: 'destructive', handler: (datos: { motivo?: string }) => {
          const motivo = datos.motivo?.trim();
          if (!motivo) { this.toast.advertencia('Escribe el motivo de la anulación'); return false; }
          this.confirmarAnulacion(b, motivo);
          return true;
        } },
      ],
    });
    await alerta.present();
  }

  private confirmarAnulacion(b: Baja, motivo: string): void {
    this.guardando = true;
    this.padron.anularBaja(b.baj_id, motivo).subscribe({
      next: actualizada => {
        this.guardando = false;
        if (b.baj_estado !== 'PENDIENTE') this.derechosModificados.emit();
        this.toast.exito(b.baj_estado === 'PENDIENTE' ? 'Solicitud rechazada.' : 'Baja anulada.');
        this.seleccionada = actualizada;
        this.cargar();
      },
      error: err => { this.guardando = false; this.toast.error(this.mensaje(err)); },
    });
  }

  /** `AVC_04` no se le muestra a nadie tal cual. */
  etiquetaDocumento(tipo: string): string {
    const especiales: Record<string, string> = {
      AVC_04: 'Formulario AVC-04', CI_TITULAR: 'Cédula de identidad',
      CARNET_ASEGURADO: 'Carnet de asegurado', ULTIMA_BOLETA_PAGO: 'Última boleta de pago',
      CARTA_RENUNCIA: 'Carta de renuncia aceptada', MEMORANDUM_DESPIDO: 'Memorándum de despido',
      FINIQUITO: 'Finiquito visado', CERTIFICADO_DEFUNCION: 'Certificado de defunción',
      SENTENCIA_DIVORCIO: 'Sentencia de divorcio', CERTIFICADO_ESTUDIOS: 'Certificado de estudios',
    };
    return especiales[tipo] ?? tipo.replace(/_/g, ' ').toLowerCase();
  }

  private mensaje(err: unknown): string {
    return (err as { error?: { error?: { message?: string } } })?.error?.error?.message
      ?? 'No se pudo completar la operación';
  }
}
