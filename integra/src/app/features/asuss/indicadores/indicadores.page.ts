import { Component, OnInit } from '@angular/core';
import { AsussService, IndicadorAsuss } from '../../../core/services/asuss.service';

@Component({ standalone: false, selector: 'app-indicadores', templateUrl: './indicadores.page.html', styleUrls: ['./indicadores.page.scss'] })
export class IndicadoresPage implements OnInit {
  indicadores: IndicadorAsuss[] = [];
  filtrados: IndicadorAsuss[] = [];
  categorias: string[] = [];
  categoriaActiva = 'Todas';
  cargando = true;

  constructor(private asussService: AsussService) {}
  ngOnInit(): void {
    this.asussService.listarIndicadores().subscribe(l => {
      this.indicadores = l;
      this.filtrados = l;
      this.categorias = ['Todas', ...new Set(l.map(i => i.categoria))];
      this.cargando = false;
    });
  }

  seleccionarCategoria(c: string): void { this.categoriaActiva = c; this.filtrados = c === 'Todas' ? this.indicadores : this.indicadores.filter(i => i.categoria === c); }
  cumplen(): number { return this.indicadores.filter(i => i.cumple).length; }
  colorCumplimiento(i: IndicadorAsuss): string { return i.cumple ? 'success' : 'danger'; }
  iconoTendencia(t: string): string { return ({ up: 'trending-up-outline', down: 'trending-down-outline', stable: 'remove-outline' } as any)[t] ?? 'remove-outline'; }
  colorTendencia(i: IndicadorAsuss): string {
    if (i.tendencia === 'stable') return 'medium';
    const mejora = (i.valor > i.meta && i.tendencia === 'up') || (i.valor < i.meta && i.tendencia === 'down');
    return mejora ? 'success' : 'danger';
  }
}
