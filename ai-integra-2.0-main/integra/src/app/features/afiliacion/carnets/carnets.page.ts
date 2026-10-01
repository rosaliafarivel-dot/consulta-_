import { Component } from '@angular/core';
import { combineLatest, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { Afiliacion, Paciente, PacienteBeneficiario } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { ETIQUETA_PARENTESCO } from '../estados-afiliacion';

interface CarnetInfo {
  tipo: 'asegurado' | 'beneficiario';
  ci: string;
  ciExpedicion: string;
  nombre: string;
  apellidos: string;
  fechaNacimiento: string;
  genero: string;
  grupoSanguineo?: string;
  estado: string;
  relacion?: string;
  numPatronal?: string;
  empresa?: string;
  titular?: string;
  fechaAfiliacion?: string;
}

@Component({
  standalone: false,
  selector: 'app-carnets',
  templateUrl: './carnets.page.html',
  styleUrls: ['./carnets.page.scss']
})
export class CarnetsPage {
  vista: 'busqueda' | 'carnet' = 'busqueda';
  ci = '';
  buscando = false;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' = 'idle';

  asegurado: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  /** Afiliación vigente del titular: de ahí salen número patronal y fecha de alta. */
  afiliacion: Afiliacion | null = null;
  carnet: CarnetInfo | null = null;

  constructor(private padron: PadronService) {}

  buscar(): void {
    const ciTrim = this.ci.trim();
    if (!ciTrim) return;
    this.buscando = true;
    this.estadoBusqueda = 'idle';
    this.asegurado = null;
    this.beneficiarios = [];

    this.padron.buscarPorDocumento(ciTrim).pipe(
      switchMap(persona => {
        if (!persona) return of<[Paciente | undefined, PacienteBeneficiario[], Afiliacion[]]>([undefined, [], []]);
        return combineLatest([
          of(persona),
          this.padron.beneficiariosDe(persona.id),
          this.padron.historialAfiliaciones(persona.id)
        ]);
      })
    ).subscribe(([persona, beneficiarios, afiliaciones]) => {
      this.buscando = false;
      if (!persona) { this.estadoBusqueda = 'no_encontrado'; return; }
      this.asegurado = persona;
      this.beneficiarios = beneficiarios;
      this.afiliacion = afiliaciones.find(a => a.vigente) ?? null;
      this.estadoBusqueda = 'encontrado';
    });
  }

  generarCarnetAsegurado(): void {
    if (!this.asegurado) return;
    if (!this.asegurado) return;
    this.carnet = {
      tipo: 'asegurado',
      ci: this.asegurado.numeroDocumento ?? 'Sin documento',
      ciExpedicion: this.asegurado.lugarExpedicion ?? '',
      nombre: this.asegurado.nombres,
      apellidos: `${this.asegurado.primerApellido} ${this.asegurado.segundoApellido ?? ''}`.trim(),
      fechaNacimiento: this.asegurado.fechaNacimiento,
      genero: this.asegurado.sexo === 'M' ? 'Masculino' : 'Femenino',
      grupoSanguineo: this.asegurado.grupoSanguineo ?? undefined,
      // En el carné interesa lo operativo: si tiene o no derechos vigentes.
      estado: this.asegurado.derechos.vigente ? 'vigente' : 'sin derechos',
      numPatronal: this.afiliacion?.numeroPatronal ?? undefined,
      empresa: this.asegurado.empleador?.razonSocial,
      fechaAfiliacion: this.afiliacion?.fechaInicio
    };
    this.vista = 'carnet';
  }

  generarCarnetBeneficiario(b: PacienteBeneficiario): void {
    if (!this.asegurado) return;
    this.carnet = {
      tipo: 'beneficiario',
      ci: b.numeroDocumento ?? 'Sin documento',
      ciExpedicion: b.lugarExpedicion ?? '',
      nombre: b.nombres,
      apellidos: `${b.primerApellido} ${b.segundoApellido ?? ''}`.trim(),
      fechaNacimiento: b.fechaNacimiento,
      genero: b.sexo === 'M' ? 'Masculino' : 'Femenino',
      grupoSanguineo: b.grupoSanguineo ?? undefined,
      estado: b.derechos.vigente ? 'vigente' : 'sin derechos',
      relacion: b.parentesco ?? undefined,
      numPatronal: this.afiliacion?.numeroPatronal ?? undefined,
      titular: this.asegurado.nombreCompleto
    };
    this.vista = 'carnet';
  }

  volverBusqueda(): void {
    this.carnet = null;
    this.vista = 'busqueda';
  }

  limpiar(): void {
    this.ci = '';
    this.asegurado = null;
    this.beneficiarios = [];
    this.afiliacion = null;
    this.estadoBusqueda = 'idle';
  }

  imprimir(): void {
    window.print();
  }

  relacionLabel(rel: string | null | undefined): string {
    if (!rel) return '';
    return ETIQUETA_PARENTESCO[rel as keyof typeof ETIQUETA_PARENTESCO] ?? rel;
  }

  edad(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let e = hoy.getFullYear() - nac.getFullYear();
    if (hoy.getMonth() - nac.getMonth() < 0 || (hoy.getMonth() === nac.getMonth() && hoy.getDate() < nac.getDate())) e--;
    return e;
  }

  fechaFormateada(iso: string): string {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  fechaEmision(): string {
    return new Date().toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  vigenciaHasta(): string {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  generarQR(texto: string): string {
    const cells = 21;
    const cs = 8;
    const size = cells * cs;

    let seed = 0;
    for (let i = 0; i < texto.length; i++) seed = (seed * 31 + texto.charCodeAt(i)) & 0x7fffffff;

    const rng = () => { seed = (seed * 1664525 + 1013904223) & 0x7fffffff; return seed / 0x7fffffff; };

    const mkr = (cx: number, cy: number) =>
      `<rect x="${cx * cs}" y="${cy * cs}" width="${7 * cs}" height="${7 * cs}" fill="#000"/>` +
      `<rect x="${(cx + 1) * cs}" y="${(cy + 1) * cs}" width="${5 * cs}" height="${5 * cs}" fill="#fff"/>` +
      `<rect x="${(cx + 2) * cs}" y="${(cy + 2) * cs}" width="${3 * cs}" height="${3 * cs}" fill="#000"/>`;

    let rects = `<rect width="${size}" height="${size}" fill="#fff"/>`;
    rects += mkr(0, 0) + mkr(14, 0) + mkr(0, 14);

    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        if ((r < 9 && c < 9) || (r < 9 && c >= 13) || (r >= 13 && c < 9)) continue;
        if (rng() > 0.5) rects += `<rect x="${c * cs}" y="${r * cs}" width="${cs}" height="${cs}" fill="#000"/>`;
      }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rects}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
}
