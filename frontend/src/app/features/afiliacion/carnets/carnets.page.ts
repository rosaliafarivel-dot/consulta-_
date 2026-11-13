import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AlertController } from '@ionic/angular';
import { combineLatest, firstValueFrom, forkJoin, of, Subscription, timer } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Afiliacion, Paciente, PacienteBeneficiario } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { PadronLegadoService } from '../../../core/services/padron-legado.service';
import { PersonaFotoService } from '../../../core/services/persona-foto.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ETIQUETA_PARENTESCO } from '../estados-afiliacion';
import { CarnetPdfService } from './carnet-pdf.service';
import { FOTO_SUBIDA, VarianteLetra } from './carnet.config';
import {
  ComplementosCarnet, DatosCarnet, datosCarnetBeneficiario, datosCarnetTitular,
} from './carnet.util';
import { blobADataUrl, recortarFoto, validarArchivoFoto } from './foto.util';

const LIMITE_COINCIDENCIAS = 5;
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
export class CarnetsPage implements OnDestroy {
  vista: 'busqueda' | 'carnet' = 'busqueda';

  /** CI, matrícula o parte del nombre. */
  termino = '';
  buscando = false;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' | 'elegir' = 'idle';
  errorBusqueda = false;
  private consulta?: Subscription;

  coincidencias: Paciente[] = [];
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
  errorPdf: string | null = null;
  avisos: string[] = [];
  sinDerechos: string[] = [];
  pdfUrl: SafeResourceUrl | null = null;
  private pdfUrlCrudo: string | null = null;
  private pdfBlob: Blob | null = null;

  // ── Foto (solo cuando el carnet es de una persona) ──
  subiendoFoto = false;

  @ViewChild('marco') marco?: ElementRef<HTMLIFrameElement>;
  @ViewChild('archivoFoto') archivoFoto?: ElementRef<HTMLInputElement>;

  constructor(
    private padron: PadronService,
    private legado: PadronLegadoService,
    private fotos: PersonaFotoService,
    private pdf: CarnetPdfService,
    private auth: AuthService,
    private sanitizer: DomSanitizer,
    private alertController: AlertController,
    private toast: ToastService
  ) {}

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.liberarPdf();
  }

  get puedeEditarFoto(): boolean {
    return ROLES_QUE_EDITAN.includes(this.auth.obtenerRolActual()?.rls_codigo ?? '');
  }

  /** La foto solo se gestiona cuando el PDF es de una persona, no del grupo familiar. */
  get personaUnica(): Paciente | null {
    return this.integrantes.length === 1 ? this.integrantes[0].persona : null;
  }

  get fotoActual(): string | null {
    return this.carnets.length === 1 ? this.carnets[0].fotoDataUrl : null;
  }

  get tituloCarnet(): string {
    return this.carnets.length === 1 ? this.carnets[0].nombreCompleto : `Grupo familiar (${this.carnets.length} carnets)`;
  }

  // ── Búsqueda ───────────────────────────────────────────────────────

  abrirSugerencias(): void {
    if (!this.buscando && this.estadoBusqueda === 'idle' && !this.errorBusqueda) this.buscar(this.termino);
  }

  buscar(termino: string): void {
    this.limpiar();
    this.termino = termino;
    this.buscando = true;

    this.consulta = timer(250).pipe(
      switchMap(() => this.padron.buscarPacientes({ q: termino.trim() || undefined, limit: LIMITE_COINCIDENCIAS }))
    ).subscribe({
      next: pagina => {
        this.buscando = false;
        this.coincidencias = pagina.items.slice(0, LIMITE_COINCIDENCIAS);
        this.estadoBusqueda = this.coincidencias.length ? 'elegir' : 'no_encontrado';
      },
      error: () => { this.buscando = false; this.errorBusqueda = true; }
    });
  }

  /** Carga lo que el carnet necesita: beneficiarios y afiliación del titular. */
  seleccionar(persona: Paciente): void {
    this.consulta?.unsubscribe();
    this.coincidencias = [];
    this.estadoBusqueda = 'idle';
    this.buscando = true;
    const esBeneficiario = persona.rol === 'BENEFICIARIO' && !!persona.titularPersonaId;
    const titular$ = esBeneficiario ? this.padron.obtenerPaciente(persona.titularPersonaId as number) : of(persona);
    const titularId = esBeneficiario ? (persona.titularPersonaId as number) : persona.id;

    this.consulta = combineLatest([
      titular$,
      this.padron.beneficiariosDe(titularId),
      this.padron.historialAfiliaciones(titularId)
    ]).subscribe({
      next: ([titular, beneficiarios, afiliaciones]) => {
        this.buscando = false;
        this.asegurado = titular;
        this.elegidoBeneficiario = esBeneficiario ? persona : null;
        this.beneficiarios = beneficiarios;
        this.afiliacion = afiliaciones.find(a => a.vigente) ?? null;
        this.estadoBusqueda = 'encontrado';
      },
      error: () => { this.buscando = false; this.errorBusqueda = true; }
    });
  }

  limpiar(): void {
    this.consulta?.unsubscribe();
    this.buscando = false;
    this.termino = '';
    this.asegurado = null;
    this.elegidoBeneficiario = null;
    this.beneficiarios = [];
    this.coincidencias = [];
    this.afiliacion = null;
    this.errorBusqueda = false;
    this.estadoBusqueda = 'idle';
  }

  relacionLabel(rel: string | null | undefined): string {
    if (!rel) return '';
    return ETIQUETA_PARENTESCO[rel as keyof typeof ETIQUETA_PARENTESCO] ?? rel;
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
    this.integrantes = integrantes;
    this.vista = 'carnet';
    this.generando = true;
    this.errorPdf = null;
    this.avisos = [];
    this.sinDerechos = integrantes.filter(i => !i.persona.derechos.vigente).map(i => i.persona.nombreCompleto);
    this.liberarPdf();
    try {
      this.carnets = await Promise.all(integrantes.map(i => this.armarDatos(i)));
      await this.renderizar();
    } catch (err) {
      this.errorPdf = this.mensajeDe(err, 'No se pudo generar el PDF del carnet');
    } finally {
      this.generando = false;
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
    const [foto, rastro] = await firstValueFrom(forkJoin([
      this.fotos.obtener(persona.id).pipe(catchError(() => {
        this.avisos.push(`No se pudo cargar la foto de ${persona.nombreCompleto}; el carnet saldrá sin ella.`);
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
    this.liberarPdf();
    this.pdfBlob = await this.pdf.generar(this.carnets, this.variante);
    this.pdfUrlCrudo = URL.createObjectURL(this.pdfBlob);
    this.pdfUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfUrlCrudo);
  }

  async cambiarVariante(variante: VarianteLetra): Promise<void> {
    if (variante === this.variante || this.generando) return;
    this.variante = variante;
    this.generando = true;
    try {
      await this.renderizar();
    } catch (err) {
      this.errorPdf = this.mensajeDe(err, 'No se pudo generar el PDF del carnet');
    } finally {
      this.generando = false;
    }
  }

  private liberarPdf(): void {
    if (this.pdfUrlCrudo) URL.revokeObjectURL(this.pdfUrlCrudo);
    this.pdfUrlCrudo = null;
    this.pdfUrl = null;
    this.pdfBlob = null;
  }

  volverBusqueda(): void {
    this.liberarPdf();
    this.carnets = [];
    this.integrantes = [];
    this.vista = 'busqueda';
  }

  // ── Descargar e imprimir ───────────────────────────────────────────

  descargar(): void {
    if (!this.pdfBlob) return;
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

  elegirFoto(): void {
    this.archivoFoto?.nativeElement.click();
  }

  async fotoElegida(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = ''; // permite volver a elegir el mismo archivo
    const persona = this.personaUnica;
    if (!archivo || !persona) return;

    const problema = validarArchivoFoto(archivo);
    if (problema) { void this.toast.error(problema); return; }

    this.subiendoFoto = true;
    try {
      const recortada = await this.recortar(archivo);
      await firstValueFrom(this.fotos.subir(persona.id, recortada));
      this.carnets = [{ ...this.carnets[0], fotoDataUrl: await blobADataUrl(recortada) }];
      await this.renderizar();
      void this.toast.exito('Foto guardada');
    } catch (err) {
      void this.toast.error(this.mensajeDe(err, 'No se pudo guardar la foto'));
    } finally {
      this.subiendoFoto = false;
    }
  }

  /** Aparte para poder reemplazarlo en pruebas: usa canvas, que no existe fuera de un navegador. */
  protected recortar(archivo: Blob): Promise<Blob> {
    return recortarFoto(archivo, FOTO_SUBIDA.ancho, FOTO_SUBIDA.alto, FOTO_SUBIDA.calidad);
  }

  async quitarFoto(): Promise<void> {
    const persona = this.personaUnica;
    if (!persona) return;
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
    this.subiendoFoto = true;
    try {
      await firstValueFrom(this.fotos.eliminar(persona.id));
      this.carnets = [{ ...this.carnets[0], fotoDataUrl: null }];
      await this.renderizar();
      void this.toast.exito('Foto eliminada');
    } catch (err) {
      void this.toast.error(this.mensajeDe(err, 'No se pudo quitar la foto'));
    } finally {
      this.subiendoFoto = false;
    }
  }

  /** Mensaje del servidor si lo hay (`{ error: { message } }`), si no el texto del error, si no el genérico. */
  private mensajeDe(err: unknown, porDefecto: string): string {
    const e = err as { error?: { error?: { message?: string } }; message?: string } | null;
    return e?.error?.error?.message ?? (err instanceof Error ? err.message : undefined) ?? porDefecto;
  }
}
