import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { firstValueFrom, forkJoin, of, Subscription, timer } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Afiliacion, Paciente, PacienteBeneficiario } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { PadronLegadoService } from '../../../core/services/padron-legado.service';
import { PersonaFotoService } from '../../../core/services/persona-foto.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CONDICIONES, ETIQUETA_PARENTESCO } from '../estados-afiliacion';
import { CarnetPdfService } from './carnet-pdf.service';
import { CarnetEncontrado, CarnetsService, ConteosCarnet, formatearNumeroEmision, KardexTitular, ResultadoBusquedaCarnet } from './carnets.service';
import { FOTO_SUBIDA, VarianteLetra } from './carnet.config';
import {
  ComplementosCarnet, DatosCarnet, datosCarnetBeneficiario, datosCarnetTitular, telefonoReferenciaValido,
} from './carnet.util';
import { blobADataUrl } from './foto.util';

/** Roles que pueden cambiar fotos: los mismos que el servidor deja escribir en el padrón. */
const ROLES_QUE_EDITAN = ['admin', 'recepcionista'];

/** Una persona cuyo carnet se va a armar, con su rol en el grupo familiar. */
interface Integrante {
  persona: Paciente;
  titular: boolean;
}

@Component({
  standalone: false,
  selector: 'app-carnets',
  templateUrl: './carnets.page.html',
  styleUrls: ['./carnets.page.scss']
})
export class CarnetsPage implements OnInit, OnDestroy {
  vista: 'busqueda' | 'carnet' | 'kardex' | 'bitacora' | 'firmas' = 'busqueda';
  soloKardex = false;
  /** Se llegó desde Consulta de Vigencia de Derechos: «Volver» regresa allí y no a la búsqueda. */
  desdeVigencia = false;
  readonly numeroEmision = formatearNumeroEmision;
  private parametros?: Subscription;
  private solicitud = 0;

  kardex: KardexTitular | null = null;
  conteos: ConteosCarnet | null = null;
  cargandoKardex = false;
  errorKardex = false;

  termino = '';
  private consultaActiva = '';
  private consultaBusqueda?: Subscription;
  readonly porPaginaBusqueda = 5;
  paginaBusqueda = 1;
  totalCoincidencias = 0;
  buscando = false;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' | 'elegir' = 'idle';
  errorBusqueda = false;

  coincidencias: ResultadoBusquedaCarnet[] = [];
  /** Titular de la selección; si se eligió un beneficiario, es el titular de éste. */
  asegurado: Paciente | null = null;
  /** Beneficiario elegido directamente en la búsqueda (por matrícula o nombre). */
  elegidoBeneficiario: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  /** Afiliación vigente del titular: de ahí salen número patronal y regional. */
  afiliacion: Afiliacion | null = null;

  // ── Carnet abierto ──
  private integrantes: Integrante[] = [];
  carnets: DatosCarnet[] = [];
  variante: VarianteLetra = 'normal';
  generando = false;
  emitiendo = false;
  emitido = false;
  private operacionId: string | null = null;
  errorPdf: string | null = null;
  avisos: string[] = [];
  sinDerechos: string[] = [];
  pdfUrl: SafeResourceUrl | null = null;
  zoomPdf: number | null = null;
  readonly nivelesZoomPdf = [50, 75, 100, 125, 150, 200, 250];
  private pdfUrlCrudo: string | null = null;
  private pdfBlob: Blob | null = null;

  // ── Foto (solo cuando el carnet es de una persona) ──
  subiendoFoto = false;
  editandoFoto = false;
  pdfEncuadreUrl: SafeResourceUrl | null = null;
  private urlEncuadreCruda: string | null = null;
  private esperaEncuadre?: ReturnType<typeof setTimeout>;
  private revisionEncuadre = 0;

  @ViewChild('marco') marco?: ElementRef<HTMLIFrameElement>;

  constructor(
    private padron: PadronService,
    private legado: PadronLegadoService,
    private fotos: PersonaFotoService,
    private pdf: CarnetPdfService,
    private carnetsApi: CarnetsService,
    private route: ActivatedRoute,
    private auth: AuthService,
    private sanitizer: DomSanitizer,
    private alertController: AlertController,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.soloKardex = this.route.snapshot.data['vista'] === 'kardex';
    this.parametros = this.route.queryParamMap.subscribe(params => {
      const personaId = Number(params.get('personaId'));
      const titularId = Number(params.get('titularId'));
      this.desdeVigencia = params.get('origen') === 'vigencia';
      this.volverBusqueda();
      this.limpiar();
      if (Number.isInteger(personaId) && personaId > 0) {
        const solicitud = ++this.solicitud;
        const vista = this.soloKardex || params.get('vista') === 'kardex' ? 'kardex' : 'carnet';
        this.buscando = true;
        this.padron.obtenerPaciente(personaId).subscribe({
          next: persona => {
            if (solicitud === this.solicitud) {
              this.seleccionar(persona, vista, Number.isInteger(titularId) && titularId > 0 ? titularId : undefined);
            }
          },
          error: () => this.fallarBusqueda(solicitud),
        });
      }
    });
  }

  ngOnDestroy(): void {
    this.cerrarEditorFoto();
    this.parametros?.unsubscribe();
    this.consultaBusqueda?.unsubscribe();
    this.solicitud += 1;
    this.liberarPdf();
  }

  ionViewWillLeave(): void {
    this.cerrarEditorFoto();
  }

  get puedeEditarFoto(): boolean {
    return ROLES_QUE_EDITAN.includes(this.auth.obtenerRolActual()?.rls_codigo ?? '');
  }

  get puedeConfigurarFirma(): boolean {
    return this.auth.obtenerRolActual()?.rls_codigo === 'admin';
  }

  /** La foto solo se gestiona cuando el PDF es de una persona, no del grupo familiar. */
  get personaUnica(): Paciente | null {
    return this.integrantes.length === 1 ? this.integrantes[0].persona : null;
  }

  get fotoActual(): string | null {
    return this.carnets.length === 1 ? this.carnets[0].fotoDataUrl : null;
  }

  get fotoEnCurso(): boolean {
    return this.editandoFoto || this.subiendoFoto;
  }

  get tituloCarnet(): string {
    return this.carnets.length === 1 ? this.carnets[0].nombreCompleto : `Grupo familiar (${this.carnets.length} carnets)`;
  }

  get integrantesLabel(): string {
    if (this.carnets.some(carnet => carnet.numeroEmision)) return 'Volver a generar PDF';
    return this.integrantes.length === 1 ? 'Emitir carnet' : `Emitir ${this.integrantes.length} carnets`;
  }

  // ── Búsqueda ───────────────────────────────────────────────────────

  get paginasBusqueda(): number {
    return Math.ceil(this.totalCoincidencias / this.porPaginaBusqueda);
  }

  codigoCarnetBusqueda(carnet: CarnetEncontrado): string {
    return `${carnet.gestion}-${String(carnet.numero).padStart(6, '0')}`;
  }

  abrirSugerencias(): void {
    if (!this.buscando && this.estadoBusqueda === 'idle' && !this.errorBusqueda) this.buscar();
  }

  buscarTermino(termino: string): void {
    this.termino = termino;
    this.buscar();
  }

  buscar(paginaSolicitada = 1): void {
    this.consultaBusqueda?.unsubscribe();
    const termino = this.termino.trim();
    const paginaActual = termino === this.consultaActiva ? paginaSolicitada : 1;
    this.consultaActiva = termino;
    const solicitud = ++this.solicitud;
    this.buscando = true;
    this.errorBusqueda = false;
    this.estadoBusqueda = 'idle';
    this.asegurado = null;
    this.elegidoBeneficiario = null;
    this.beneficiarios = [];
    this.coincidencias = [];
    this.totalCoincidencias = 0;
    this.reiniciarKardex();

    this.consultaBusqueda = timer(250).pipe(
      switchMap(() => this.carnetsApi.buscar(termino, paginaActual, this.porPaginaBusqueda))
    ).subscribe({
      next: pagina => {
        if (solicitud !== this.solicitud) return;
        this.buscando = false;
        this.coincidencias = pagina.items;
        this.totalCoincidencias = pagina.total;
        this.paginaBusqueda = pagina.page;
        if (pagina.items.length === 0) { this.estadoBusqueda = 'no_encontrado'; return; }
        this.estadoBusqueda = 'elegir';
      },
      error: () => this.fallarBusqueda(solicitud)
    });
  }

  /** Carga lo que el carnet necesita: beneficiarios y afiliación del titular. */
  seleccionar(persona: ResultadoBusquedaCarnet, destino?: 'kardex' | 'carnet', titularForzado?: number): void {
    this.consultaBusqueda?.unsubscribe();
    const solicitud = ++this.solicitud;
    this.buscando = true;
    this.reiniciarKardex();
    const titularId = titularForzado ?? persona.carnetEncontrado?.titularPersonaId
      ?? (persona.rol === 'BENEFICIARIO' ? persona.titularPersonaId : null) ?? persona.id;
    const esBeneficiario = titularId !== persona.id;
    const titular$ = esBeneficiario ? this.padron.obtenerPaciente(titularId) : of(persona);

    forkJoin([
      titular$,
      this.padron.beneficiariosDe(titularId),
      this.padron.historialAfiliaciones(titularId)
    ]).subscribe({
      next: ([titular, beneficiarios, afiliaciones]) => {
        if (solicitud !== this.solicitud) return;
        const beneficiario = beneficiarios.find(b => b.id === persona.id);
        const carnetHistorico = esBeneficiario && !beneficiario && persona.carnetEncontrado?.titularPersonaId === titularId;
        if (esBeneficiario && !beneficiario && !carnetHistorico) {
          this.fallarBusqueda(solicitud);
          return;
        }
        this.buscando = false;
        this.asegurado = titular;
        this.elegidoBeneficiario = esBeneficiario ? beneficiario ?? null : null;
        this.beneficiarios = [...new Map(beneficiarios.map(b => [b.id, b])).values()];
        this.afiliacion = afiliaciones.find(a => a.vigente) ?? afiliaciones[0] ?? null;
        this.estadoBusqueda = 'encontrado';
        this.cargarKardex();
        if (destino === 'kardex' || this.soloKardex || carnetHistorico) this.vista = 'kardex';
        if (destino === 'carnet') {
          if (this.elegidoBeneficiario) this.generarCarnetBeneficiario(this.elegidoBeneficiario);
          else this.generarCarnetAsegurado();
        }
      },
      error: () => this.fallarBusqueda(solicitud)
    });
  }

  limpiar(): void {
    this.consultaBusqueda?.unsubscribe();
    this.solicitud += 1;
    this.buscando = false;
    this.termino = '';
    this.consultaActiva = '';
    this.paginaBusqueda = 1;
    this.totalCoincidencias = 0;
    this.asegurado = null;
    this.elegidoBeneficiario = null;
    this.beneficiarios = [];
    this.coincidencias = [];
    this.afiliacion = null;
    this.errorBusqueda = false;
    this.estadoBusqueda = 'idle';
    this.reiniciarKardex();
  }

  private fallarBusqueda(solicitud: number): void {
    if (solicitud !== this.solicitud) return;
    this.buscando = false;
    this.errorBusqueda = true;
  }

  private reiniciarKardex(): void {
    this.kardex = null;
    this.conteos = null;
    this.cargandoKardex = false;
    this.errorKardex = false;
  }

  verKardex(): void {
    this.vista = 'kardex';
    this.cargarKardex();
  }

  cargarKardex(): void {
    if (!this.asegurado || this.cargandoKardex) return;
    const solicitud = this.solicitud;
    this.cargandoKardex = true;
    this.errorKardex = false;
    this.carnetsApi.kardex(this.asegurado.id).subscribe({
      next: kardex => {
        if (solicitud !== this.solicitud) return;
        this.kardex = kardex;
        // Una emisión confirmada después de iniciar la consulta ya actualizó el contador.
        if (!this.emitido) this.conteos = kardex.totales;
        this.cargandoKardex = false;
      },
      error: () => {
        if (solicitud !== this.solicitud) return;
        this.cargandoKardex = false;
        this.errorKardex = true;
      },
    });
  }

  relacionLabel(rel: string | null | undefined): string {
    if (!rel) return '';
    return ETIQUETA_PARENTESCO[rel as keyof typeof ETIQUETA_PARENTESCO] ?? rel;
  }

  condicionLabel(condicion: string): string {
    return CONDICIONES.find(({ valor }) => valor === condicion)?.etiqueta ?? condicion;
  }

  afiliacionesActivas(historial: KardexTitular): number {
    return historial.afiliaciones.filter(afiliacion => afiliacion.estado === 'ACTIVA').length;
  }

  inicialesNombre(nombre: string): string {
    const [apellidos = '', nombres = ''] = nombre.split(',');
    const inicialApellido = apellidos.trim().split(/\s+/)[0]?.[0] ?? '';
    const inicialNombre = nombres.trim().split(/\s+/)[0]?.[0] ?? '';
    return `${inicialApellido}${inicialNombre}`.toLocaleUpperCase('es-BO') || 'AF';
  }

  async copiarMatricula(): Promise<void> {
    const matricula = this.asegurado?.matricula?.trim();
    if (!matricula) return;
    try {
      await navigator.clipboard.writeText(matricula);
      await this.toast.exito('Matrícula copiada');
    } catch {
      await this.toast.advertencia('No se pudo copiar la matrícula en este navegador');
    }
  }

  // ── Abrir carnets ──────────────────────────────────────────────────

  generarCarnetAsegurado(): void {
    if (this.asegurado) void this.abrir([{ persona: this.asegurado, titular: true }]);
  }

  generarCarnetBeneficiario(b: Paciente): void {
    void this.abrir([{ persona: b, titular: false }]);
  }

  /** Titular y todos sus beneficiarios, en un solo PDF. */
  generarGrupoFamiliar(): void {
    if (!this.asegurado) return;
    void this.abrir([
      { persona: this.asegurado, titular: true },
      ...this.beneficiarios.map(b => ({ persona: b as Paciente, titular: false })),
    ]);
  }

  private async abrir(integrantes: Integrante[]): Promise<void> {
    const solicitud = this.solicitud;
    this.cerrarEditorFoto();
    this.integrantes = integrantes;
    this.zoomPdf = null;
    this.vista = 'carnet';
    this.generando = true;
    this.emitido = false;
    this.operacionId = null;
    this.errorPdf = null;
    this.avisos = [];
    this.sinDerechos = integrantes.filter(i => !i.persona.derechos.vigente).map(i => i.persona.nombreCompleto);
    this.liberarPdf();
    try {
      const regional = this.afiliacion?.regional?.trim() || this.asegurado?.regional?.trim();
      const [carnets, firmaRegional] = await Promise.all([
        Promise.all(integrantes.map(i => this.armarDatos(i))),
        regional ? firstValueFrom(this.carnetsApi.firmaRegional(regional).pipe(catchError(() => of(null)))) : null,
      ]);
      if (solicitud !== this.solicitud) return;
      this.carnets = carnets.map(carnet => ({ ...carnet, firmaRegional }));
      if (!firmaRegional) {
        this.avisos.push(regional ? `Firma de jefatura médica no disponible para ${regional}.` : 'La afiliación no tiene una regional registrada.');
      }
      await this.renderizar();
    } catch (err) {
      if (solicitud !== this.solicitud) return;
      this.errorPdf = this.mensajeDe(err, 'No se pudo generar el PDF del carnet');
    } finally {
      if (solicitud === this.solicitud) this.generando = false;
    }
  }

  /** Junta los datos de la persona con su foto y su contacto de emergencia; lo que falte no bloquea el carnet. */
  private async armarDatos(i: Integrante): Promise<DatosCarnet> {
    const titular = this.asegurado as Paciente;
    const complementos = await this.cargarComplementos(i.persona);
    return i.titular
      ? datosCarnetTitular(i.persona, this.afiliacion, new Date(), complementos)
      : datosCarnetBeneficiario(i.persona, titular, this.afiliacion, new Date(), complementos);
  }

  private async cargarComplementos(persona: Paciente): Promise<ComplementosCarnet> {
    const solicitud = this.solicitud;
    const [foto, rastro] = await firstValueFrom(forkJoin([
      this.fotos.obtener(persona.id).pipe(catchError(() => {
        if (solicitud === this.solicitud) {
          this.avisos.push(`No se pudo cargar la foto de ${persona.nombreCompleto}; el carnet saldrá sin ella.`);
        }
        return of(null);
      })),
      // 404 = la persona no viene del padrón anterior: simplemente no hay contacto de emergencia.
      this.legado.dePersona(persona.id).pipe(catchError(() => of(null))),
    ]));
    return {
      fotoDataUrl: foto ? await blobADataUrl(foto) : null,
      telefonoEmergencia: rastro?.telefonoEmergencia ?? null,
    };
  }

  /** (Re)genera el PDF con los datos y la variante actuales y lo pone en la vista previa. */
  private async renderizar(): Promise<void> {
    const solicitud = this.solicitud;
    const pdfBlob = await this.pdf.generar(this.carnets, this.variante, true);
    if (solicitud !== this.solicitud) return;
    this.mostrarPdf(pdfBlob);
  }

  private mostrarPdf(pdfBlob: Blob): void {
    this.pdfBlob = pdfBlob;
    this.actualizarVisorPdf();
  }

  seleccionarZoomPdf(valor: number | null): void {
    if (valor !== null && !this.nivelesZoomPdf.includes(valor)) return;
    if (valor === this.zoomPdf) return;
    this.zoomPdf = valor;
    this.actualizarVisorPdf();
  }

  private actualizarVisorPdf(): void {
    if (!this.pdfBlob) return;
    const anterior = this.pdfUrlCrudo;
    this.pdfUrlCrudo = URL.createObjectURL(this.pdfBlob);
    const escala = this.zoomPdf === null ? 'view=FitH' : 'zoom=' + this.zoomPdf;
    const barra = this.emitido ? 'toolbar=1' : 'toolbar=0';
    this.pdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfUrlCrudo + '#' + barra + '&' + escala);
    if (anterior) URL.revokeObjectURL(anterior);
  }

  async cambiarVariante(variante: VarianteLetra): Promise<void> {
    if (variante === this.variante || this.opcionesBloqueadas) return;
    this.variante = variante;
    await this.actualizarVistaPrevia();
  }

  get opcionesBloqueadas(): boolean {
    return this.generando || this.emitiendo || this.emitido || this.fotoEnCurso;
  }

  async cambiarTelefonoReferencia(indice: number, evento: CustomEvent<{ value?: string | null }>): Promise<void> {
    const carnet = this.carnets[indice];
    if (!carnet || this.opcionesBloqueadas) return;
    const valor = evento.detail.value?.trim() || null;
    if (valor === carnet.telefonoReferencia) return;
    if (valor && !telefonoReferenciaValido(valor)) {
      if (evento.target) (evento.target as HTMLInputElement).value = carnet.telefonoReferencia ?? '';
      void this.toast.error('Escriba un teléfono de referencia válido');
      return;
    }
    this.carnets[indice] = { ...carnet, telefonoReferencia: valor };
    await this.actualizarVistaPrevia();
  }

  private async actualizarVistaPrevia(): Promise<void> {
    const solicitud = this.solicitud;
    this.generando = true;
    this.errorPdf = null;
    try {
      await this.renderizar();
    } catch (err) {
      if (solicitud === this.solicitud) {
        this.liberarPdf();
        this.errorPdf = this.mensajeDe(err, 'No se pudo generar el PDF del carnet');
      }
    } finally {
      if (solicitud === this.solicitud) this.generando = false;
    }
  }

  private liberarPdf(): void {
    if (this.pdfUrlCrudo) URL.revokeObjectURL(this.pdfUrlCrudo);
    this.pdfUrlCrudo = null;
    this.pdfUrl = null;
    this.pdfBlob = null;
  }

  volverBusqueda(): void {
    this.cerrarEditorFoto();
    this.subiendoFoto = false;
    this.liberarPdf();
    this.carnets = [];
    this.integrantes = [];
    this.generando = false;
    this.emitiendo = false;
    this.emitido = false;
    this.operacionId = null;
    this.vista = 'busqueda';
  }

  async emitir(): Promise<void> {
    if (!this.asegurado || !this.pdfBlob || this.emitiendo || this.emitido || this.fotoEnCurso) return;
    const solicitud = this.solicitud;
    this.emitiendo = true;
    try {
      // getRandomValues funciona también en las instalaciones internas servidas por HTTP.
      this.operacionId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
      const conteos = await firstValueFrom(this.carnetsApi.emitir(
        this.asegurado.id, this.integrantes.map(({ persona }) => persona.id), this.operacionId
      ));
      if (solicitud !== this.solicitud) return;
      this.conteos = conteos;
      const porPersona = new Map(conteos.emisiones.map(emision => [emision.personaId, emision]));
      this.carnets = this.carnets.map((carnet, indice) => {
        const registro = porPersona.get(this.integrantes[indice].persona.id);
        if (!registro) throw new Error('No se pudo recuperar el número de cada carnet');
        return { ...carnet, numeroEmision: this.numeroEmision(registro.gestion, registro.numero) };
      });
      const pdfDefinitivo = await this.pdf.generar(this.carnets, this.variante, false);
      if (solicitud !== this.solicitud) return;
      this.emitido = true;
      this.mostrarPdf(pdfDefinitivo);
      void this.toast.exito(this.integrantes.length === 1 ? 'Carnet emitido' : 'Carnets emitidos');
    } catch (err) {
      if (solicitud === this.solicitud) void this.toast.error(this.mensajeDe(err, 'No se pudo registrar la emisión'));
    } finally {
      if (solicitud === this.solicitud) this.emitiendo = false;
    }
  }

  descargar(): void {
    if (!this.pdfBlob || !this.emitido) return;
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(this.pdfBlob);
    enlace.download = this.nombreArchivo();
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    // Se libera después del clic: revocarla antes cancelaría la descarga en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
  }

  /** `carnet-1980-5510-QMM.pdf`, o `carnets-grupo-familiar-...` si son varios. */
  nombreArchivo(): string {
    const base = (this.carnets[0]?.qrEtiqueta ?? this.carnets[0]?.nombreCompleto ?? 'asegurado')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    return this.carnets.length > 1 ? `carnets-grupo-familiar-${base}.pdf` : `carnet-${base}.pdf`;
  }

  imprimir(): void {
    if (!this.emitido) return;
    const ventana = this.marco?.nativeElement.contentWindow;
    try {
      if (!ventana) throw new Error('sin visor');
      ventana.focus();
      ventana.print();
    } catch {
      // Algunos navegadores (móviles, Safari) no dejan imprimir el visor de PDF incrustado: se abre aparte.
      if (this.pdfBlob) window.open(URL.createObjectURL(this.pdfBlob), '_blank');
    }
  }

  // ── Foto ───────────────────────────────────────────────────────────

  abrirEditorFoto(): void {
    if (!this.personaUnica || !this.puedeEditarFoto || this.opcionesBloqueadas) return;
    this.editandoFoto = true;
  }

  cerrarEditorFoto(): void {
    this.editandoFoto = false;
    this.vistaPreviaEncuadre(null);
  }

  vistaPreviaEncuadre(lienzo: HTMLCanvasElement | null): void {
    clearTimeout(this.esperaEncuadre);
    const revision = ++this.revisionEncuadre;
    if (!lienzo || !this.editandoFoto) {
      this.liberarVistaPreviaEncuadre();
      return;
    }

    this.esperaEncuadre = setTimeout(async () => {
      const carnet = this.carnets[0];
      if (!carnet) return;
      try {
        const fotoDataUrl = lienzo.toDataURL('image/jpeg', FOTO_SUBIDA.calidad);
        const blob = await this.pdf.generar([{ ...carnet, fotoDataUrl }], this.variante, true);
        if (revision !== this.revisionEncuadre || !this.editandoFoto) return;
        this.liberarVistaPreviaEncuadre();
        this.urlEncuadreCruda = URL.createObjectURL(blob);
        this.pdfEncuadreUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
          this.urlEncuadreCruda + '#toolbar=0&page=1&view=FitH'
        );
      } catch {
        // Se conserva el último PDF disponible; el recorte sigue visible en el editor.
      }
    }, 220);
  }

  private liberarVistaPreviaEncuadre(): void {
    if (this.urlEncuadreCruda) URL.revokeObjectURL(this.urlEncuadreCruda);
    this.urlEncuadreCruda = null;
    this.pdfEncuadreUrl = null;
  }

  async guardarFoto(foto: Blob): Promise<void> {
    const persona = this.personaUnica;
    if (!persona || !this.editandoFoto || this.subiendoFoto || this.emitiendo || this.emitido) return;
    const solicitud = this.solicitud;
    this.subiendoFoto = true;
    try {
      const fotoDataUrl = await blobADataUrl(foto);
      if (solicitud !== this.solicitud) return;
      await firstValueFrom(this.fotos.subir(persona.id, foto));
      if (solicitud !== this.solicitud) return;
      this.carnets = [{ ...this.carnets[0], fotoDataUrl }];
      this.cerrarEditorFoto();
      void this.toast.exito('Foto guardada');
      await this.actualizarVistaPrevia();
    } catch (err) {
      if (solicitud === this.solicitud) void this.toast.error(this.mensajeDe(err, 'No se pudo guardar la foto'));
    } finally {
      if (solicitud === this.solicitud) this.subiendoFoto = false;
    }
  }

  async quitarFoto(): Promise<void> {
    const persona = this.personaUnica;
    if (!persona || !this.puedeEditarFoto || this.opcionesBloqueadas) return;
    const alerta = await this.alertController.create({
      header: 'Quitar foto',
      message: `Se borrará la foto de ${persona.nombreCompleto} y el carnet saldrá sin ella.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Quitar',
          role: 'destructive',
          handler: () => { void this.confirmarQuitarFoto(persona); }
        }
      ]
    });
    await alerta.present();
  }

  private async confirmarQuitarFoto(persona: Paciente): Promise<void> {
    if (this.personaUnica?.id !== persona.id || this.opcionesBloqueadas) return;
    const solicitud = this.solicitud;
    this.subiendoFoto = true;
    try {
      await firstValueFrom(this.fotos.eliminar(persona.id));
      if (solicitud !== this.solicitud) return;
      this.carnets = [{ ...this.carnets[0], fotoDataUrl: null }];
      void this.toast.exito('Foto eliminada');
      await this.actualizarVistaPrevia();
    } catch (err) {
      if (solicitud === this.solicitud) void this.toast.error(this.mensajeDe(err, 'No se pudo quitar la foto'));
    } finally {
      if (solicitud === this.solicitud) this.subiendoFoto = false;
    }
  }

  /** Mensaje del servidor si lo hay (`{ error: { message } }`), si no el texto del error, si no el genérico. */
  private mensajeDe(err: unknown, porDefecto: string): string {
    const e = err as { error?: { error?: { message?: string } }; message?: string } | null;
    return e?.error?.error?.message ?? (err instanceof Error ? err.message : undefined) ?? porDefecto;
  }
}
