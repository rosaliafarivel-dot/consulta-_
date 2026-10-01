import { Component } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Asegurado, Beneficiario, Empresa } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';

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

  asegurado: Asegurado | null = null;
  beneficiarios: Beneficiario[] = [];
  empresas: Empresa[] = [];
  carnet: CarnetInfo | null = null;

  constructor(private aseguradoService: AseguradoService) {}

  buscar(): void {
    const ciTrim = this.ci.trim();
    if (!ciTrim) return;
    this.buscando = true;
    this.estadoBusqueda = 'idle';
    this.asegurado = null;
    this.beneficiarios = [];

    combineLatest([
      this.aseguradoService.buscarPorCi(ciTrim),
      this.aseguradoService.listarBeneficiarios(),
      this.aseguradoService.listarEmpresas()
    ]).subscribe(([asegurado, todos, empresas]) => {
      this.buscando = false;
      this.empresas = empresas;
      if (!asegurado) { this.estadoBusqueda = 'no_encontrado'; return; }
      this.asegurado = asegurado;
      this.beneficiarios = todos.filter(b => b.bnf_asegurado_id === asegurado.sgr_id && b.bnf_estado === 'activo');
      this.estadoBusqueda = 'encontrado';
    });
  }

  generarCarnetAsegurado(): void {
    if (!this.asegurado) return;
    const empresa = this.empresas.find(e => e.mpr_id === this.asegurado!.sgr_empresa_id);
    this.carnet = {
      tipo: 'asegurado',
      ci: this.asegurado.sgr_ci,
      ciExpedicion: this.asegurado.sgr_ci_expedicion,
      nombre: this.asegurado.sgr_nombre,
      apellidos: `${this.asegurado.sgr_apellido_paterno} ${this.asegurado.sgr_apellido_materno}`,
      fechaNacimiento: this.asegurado.sgr_fecha_nacimiento,
      genero: this.asegurado.sgr_genero === 'M' ? 'Masculino' : 'Femenino',
      grupoSanguineo: this.asegurado.sgr_grupo_sanguineo,
      estado: this.asegurado.sgr_estado,
      numPatronal: this.asegurado.sgr_num_patronal,
      empresa: empresa?.mpr_razon_social,
      fechaAfiliacion: this.asegurado.sgr_fecha_afiliacion
    };
    this.vista = 'carnet';
  }

  generarCarnetBeneficiario(b: Beneficiario): void {
    if (!this.asegurado) return;
    this.carnet = {
      tipo: 'beneficiario',
      ci: b.bnf_ci,
      ciExpedicion: b.bnf_ci_expedicion,
      nombre: b.bnf_nombre,
      apellidos: `${b.bnf_apellido_paterno} ${b.bnf_apellido_materno}`,
      fechaNacimiento: b.bnf_fecha_nacimiento,
      genero: b.bnf_genero === 'M' ? 'Masculino' : 'Femenino',
      estado: b.bnf_estado,
      relacion: b.bnf_relacion_familiar,
      numPatronal: this.asegurado.sgr_num_patronal,
      titular: `${this.asegurado.sgr_apellido_paterno} ${this.asegurado.sgr_apellido_materno}, ${this.asegurado.sgr_nombre}`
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
    this.estadoBusqueda = 'idle';
  }

  imprimir(): void {
    window.print();
  }

  relacionLabel(rel: string): string {
    const map: Record<string, string> = { conyuge: 'Cónyuge', hijo: 'Hijo/a', dependiente: 'Dependiente' };
    return map[rel] ?? rel;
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
