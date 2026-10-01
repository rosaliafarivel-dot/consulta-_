import { Component, OnInit } from '@angular/core';
import { AsussService, IndicadorAsuss } from '../../../core/services/asuss.service';

@Component({ standalone: false, selector: 'app-tablero', templateUrl: './tablero.page.html', styleUrls: ['./tablero.page.scss'] })
export class TableroPage implements OnInit {
  indicadores: IndicadorAsuss[] = [];
  cargando = true;

  constructor(private asussService: AsussService) {}
  ngOnInit(): void { this.asussService.listarIndicadores().subscribe(l => { this.indicadores = l; this.cargando = false; }); }

  cumplen(): number { return this.indicadores.filter(i => i.cumple).length; }
  noCumplen(): number { return this.indicadores.filter(i => !i.cumple).length; }
  porCategoria(cat: string): IndicadorAsuss[] { return this.indicadores.filter(i => i.categoria === cat); }
  categorias(): string[] { return [...new Set(this.indicadores.map(i => i.categoria))]; }
  porcentajeCat(cat: string): number {
    const items = this.porCategoria(cat);
    return items.length ? Math.round((items.filter(i => i.cumple).length / items.length) * 100) : 0;
  }
  colorPct(pct: number): string { return pct >= 80 ? 'success' : pct >= 50 ? 'warning' : 'danger'; }
}
