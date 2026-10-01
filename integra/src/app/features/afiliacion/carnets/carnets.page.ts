import { Component, ElementRef, ViewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { combineLatest, of } from 'rxjs';
import { Afiliacion, Paciente, PacienteBeneficiario } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { ETIQUETA_PARENTESCO } from '../estados-afiliacion';
import { RECURSOS_CARNET } from './carnet.config';
import { DatosCarnet, datosCarnetBeneficiario, datosCarnetTitular, htmlCarnet, RecursosCarnet } from './carnet.util';

const MINIMO_BUSQUEDA = 3;

@Component({
  standalone: false,
  selector: 'app-carnets',
  templateUrl: './carnets.page.html',
  styleUrls: ['./carnets.page.scss']
})
export class CarnetsPage {
  vista: 'busqueda' | 'carnet' = 'busqueda';

  /** CI, matrícula o parte del nombre. */
  termino = '';
  buscando = false;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' | 'elegir' = 'idle';
  errorBusqueda = false;

  coincidencias: Paciente[] = [];
  /** Titular de la selección; si se eligió un beneficiario, es el titular de éste. */
  asegurado: Paciente | null = null;
  /** Beneficiario elegido directamente en la búsqueda (por matrícula o nombre). */
  elegidoBeneficiario: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  /** Afiliación vigente del titular: de ahí salen número patronal y regional. */
  afiliacion: Afiliacion | null = null;

  carnet: DatosCarnet | null = null;
  /** Documento HTML del carnet. Seguro: `htmlCarnet` escapa todo dato variable. */
  documento: SafeHtml | null = null;
  /** Persona del carnet abierto, para avisar si figura sin derechos vigentes. */
  sinDerechos = false;

  @ViewChild('marco') marco?: ElementRef<HTMLIFrameElement>;

  constructor(private padron: PadronService, private sanitizer: DomSanitizer) {}

  get terminoValido(): boolean {
    return this.termino.trim().length >= MINIMO_BUSQUEDA;
  }

  buscar(): void {
    if (!this.terminoValido) return;
    this.buscando = true;
    this.errorBusqueda = false;
    this.estadoBusqueda = 'idle';
    this.asegurado = null;
    this.elegidoBeneficiario = null;
    this.beneficiarios = [];
    this.coincidencias = [];

    this.padron.buscarPacientes({ q: this.termino.trim(), limit: 10 }).subscribe({
      next: pagina => {
        this.buscando = false;
        this.coincidencias = pagina.items;
        if (pagina.items.length === 0) { this.estadoBusqueda = 'no_encontrado'; return; }
        if (pagina.items.length === 1) { this.seleccionar(pagina.items[0]); return; }
        this.estadoBusqueda = 'elegir';
      },
      error: () => { this.buscando = false; this.errorBusqueda = true; }
    });
  }

  /** Carga lo que el carnet necesita: beneficiarios y afiliación del titular. */
  seleccionar(persona: Paciente): void {
    this.buscando = true;
    const esBeneficiario = persona.rol === 'BENEFICIARIO' && !!persona.titularPersonaId;
    const titular$ = esBeneficiario ? this.padron.obtenerPaciente(persona.titularPersonaId as number) : of(persona);
    const titularId = esBeneficiario ? (persona.titularPersonaId as number) : persona.id;

    combineLatest([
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

  generarCarnetAsegurado(): void {
    if (!this.asegurado) return;
    this.mostrar(datosCarnetTitular(this.asegurado, this.afiliacion), this.asegurado);
  }

  generarCarnetBeneficiario(b: Paciente): void {
    if (!this.asegurado) return;
    this.mostrar(datosCarnetBeneficiario(b, this.asegurado, this.afiliacion), b);
  }

  private mostrar(datos: DatosCarnet, persona: Paciente): void {
    this.carnet = datos;
    this.sinDerechos = !persona.derechos.vigente;
    this.documento = this.sanitizer.bypassSecurityTrustHtml(htmlCarnet(datos, this.recursos()));
    this.vista = 'carnet';
  }

  /** El iframe no hereda la base de la app: los recursos van con URL absoluta. */
  private recursos(): RecursosCarnet {
    const abs = (ruta: string): string => new URL(ruta, document.baseURI).href;
    const f = RECURSOS_CARNET.fuentes;
    return {
      frente: abs(RECURSOS_CARNET.frente),
      reverso: abs(RECURSOS_CARNET.reverso),
      fuentes: { regular: abs(f.regular), light: abs(f.light), semibold: abs(f.semibold), bold: abs(f.bold) }
    };
  }

  volverBusqueda(): void {
    this.carnet = null;
    this.documento = null;
    this.vista = 'busqueda';
  }

  limpiar(): void {
    this.termino = '';
    this.asegurado = null;
    this.elegidoBeneficiario = null;
    this.beneficiarios = [];
    this.coincidencias = [];
    this.afiliacion = null;
    this.errorBusqueda = false;
    this.estadoBusqueda = 'idle';
  }

  /** Imprime el documento del iframe: frente y reverso, cada uno en su hoja de 86 × 54 mm. */
  imprimir(): void {
    const ventana = this.marco?.nativeElement.contentWindow;
    if (!ventana) return;
    ventana.focus();
    ventana.print();
  }

  relacionLabel(rel: string | null | undefined): string {
    if (!rel) return '';
    return ETIQUETA_PARENTESCO[rel as keyof typeof ETIQUETA_PARENTESCO] ?? rel;
  }
}
