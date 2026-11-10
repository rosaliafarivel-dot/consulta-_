import { Component, Input, OnChanges } from '@angular/core';
import { PuntoMoraPortal } from '../../../core/models/liquidacion-portal.model';

@Component({
  standalone: false,
  selector: 'app-evolucion-mora',
  templateUrl: './evolucion-mora.component.html',
  styleUrls: ['./evolucion-mora.component.scss']
})
export class EvolucionMoraComponent implements OnChanges {
  @Input() puntos: PuntoMoraPortal[] = [];
  seleccion = 0;
  coordenadas: { x: number; y: number; punto: PuntoMoraPortal }[] = [];
  segmentos: { linea: string; area: string }[] = [];
  marcas: { valor: number; y: number }[] = [];
  baseY = 0;
  etiquetas: { x: number; fecha: string }[] = [];
  get punto(): PuntoMoraPortal | undefined { return this.puntos[this.seleccion]; }

  ngOnChanges(): void {
    this.seleccion = Math.max(0, this.puntos.length - 1);
    this.segmentos = []; this.coordenadas = []; this.marcas = []; this.etiquetas = [];
    if (!this.puntos.length) return;
    const valores = this.puntos.reduce<number[]>((lista, p) => lista.concat(p.totalLiquidacionMora, p.aporteBaseMora), []);
    const min = Math.min(...valores), max = Math.max(...valores);
    const margen = Math.max((max - min) * 0.18, 1);
    const inferior = Math.max(0, min - margen), superior = max + margen;
    const y = (valor: number) => 188 - ((valor - inferior) / (superior - inferior)) * 160;
    const inicio = Date.parse(this.puntos[0].fechaPago);
    const fin = Date.parse(this.puntos[this.puntos.length - 1].fechaPago);
    this.coordenadas = this.puntos.map(punto => ({ punto, y: y(punto.totalLiquidacionMora),
      x: fin === inicio ? 360 : 86 + (Date.parse(punto.fechaPago) - inicio) / (fin - inicio) * 610 }));
    this.baseY = y(this.puntos[0].aporteBaseMora);
    this.marcas = [inferior, (inferior + superior) / 2, superior].map(valor => ({ valor, y: y(valor) }));
    const indices = [...new Set([0, Math.floor((this.puntos.length - 1) / 2), this.puntos.length - 1])];
    this.etiquetas = indices.map(i => ({ x: this.coordenadas[i].x, fecha: this.puntos[i].fechaPago }));
    let tramo: typeof this.coordenadas = [];
    const guardar = () => {
      if (!tramo.length) return;
      const linea = tramo.map((c, i) => `${i ? 'L' : 'M'} ${c.x} ${c.y}`).join(' ');
      this.segmentos.push({ linea, area: `${linea} L ${tramo[tramo.length - 1].x} 188 L ${tramo[0].x} 188 Z` });
    };
    this.coordenadas.forEach((c, i) => {
      if (i && Date.parse(c.punto.fechaPago) - Date.parse(this.puntos[i - 1].fechaPago) > 86400000) { guardar(); tramo = []; }
      tramo.push(c);
    });
    guardar();
  }
  seleccionar(event: Event): void { this.seleccion = Number((event.target as HTMLInputElement).value); }
}
