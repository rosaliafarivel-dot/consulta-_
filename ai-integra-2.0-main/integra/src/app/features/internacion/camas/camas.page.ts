import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Cama } from '../../../core/models/internacion.model';
import { InternacionService } from '../../../core/services/internacion.service';

export interface SalaMapa { sala: string; camas: Cama[]; }
export interface PisoMapa { piso: number; salas: SalaMapa[]; }

@Component({
  standalone: false,
  selector: 'app-camas',
  templateUrl: './camas.page.html',
  styleUrls: ['./camas.page.scss']
})
export class CamasPage implements OnInit {
  camas: Cama[] = [];
  filtradas: Cama[] = [];
  resumen = { total: 0, disponibles: 0, ocupadas: 0, mantenimiento: 0 };
  filtroEstado = 'todas';
  cargando = true;
  vista: 'mapa' | 'lista' = 'mapa';
  gruposPiso: PisoMapa[] = [];

  readonly estados = ['todas', 'disponible', 'ocupada', 'mantenimiento', 'reservada'];

  constructor(private internacionService: InternacionService) {}

  ngOnInit(): void {
    combineLatest([
      this.internacionService.listarCamas(),
      this.internacionService.resumenOcupacion()
    ]).subscribe(([camas, resumen]) => {
      this.camas = camas;
      this.filtradas = camas;
      this.resumen = resumen;
      this.gruposPiso = this.agruparPorPisoYSala(camas);
      this.cargando = false;
    });
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.filtradas = estado === 'todas' ? this.camas : this.camas.filter(c => c.cms_estado === estado);
    this.gruposPiso = this.agruparPorPisoYSala(this.filtradas);
  }

  /** Agrupa las camas por piso y sala — es la distribución física real del servicio, para el "Mapa de camas". */
  private agruparPorPisoYSala(camas: Cama[]): PisoMapa[] {
    const porPiso = new Map<number, Map<string, Cama[]>>();
    for (const c of camas) {
      if (!porPiso.has(c.cms_piso)) porPiso.set(c.cms_piso, new Map());
      const porSala = porPiso.get(c.cms_piso)!;
      if (!porSala.has(c.cms_sala)) porSala.set(c.cms_sala, []);
      porSala.get(c.cms_sala)!.push(c);
    }
    return Array.from(porPiso.entries())
      .sort(([a], [b]) => a - b)
      .map(([piso, salas]) => ({
        piso,
        salas: Array.from(salas.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([sala, camasSala]) => ({ sala, camas: camasSala.sort((a, b) => a.cms_numero.localeCompare(b.cms_numero, undefined, { numeric: true })) })),
      }));
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { disponible: 'success', ocupada: 'danger', mantenimiento: 'warning', reservada: 'primary' };
    return m[estado] ?? 'medium';
  }

  iconoTipo(tipo: string): string {
    const m: Record<string, string> = { basica: 'bed-outline', intermedia: 'medical-outline', critica: 'pulse-outline', pediatrica: 'happy-outline', neonatal: 'heart-outline' };
    return m[tipo] ?? 'bed-outline';
  }
}
