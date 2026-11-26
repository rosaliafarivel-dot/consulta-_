import { Component, Input, OnChanges } from '@angular/core';
import { PuntoMoraPortal } from '../../../core/models/liquidacion-portal.model';

const DIA_MS = 86400000;
interface CoordenadaMora { fecha: number; x: number; y: number; }

@Component({
  standalone: false,
  selector: 'app-evolucion-mora',
  templateUrl: './evolucion-mora.component.html',
  styleUrls: ['./evolucion-mora.component.scss']
})
export class EvolucionMoraComponent implements OnChanges {
  @Input() puntos: PuntoMoraPortal[] = [];
  @Input() fechaPago = '';
  segmentos: { linea: string; area: string }[] = [];
  marcas: { valor: number; y: number }[] = [];
  baseY = 0;
  etiquetas: { fecha: string; x: number }[] = [];
  extremo: CoordenadaMora | null = null;
  hayHuecos = false;

  ngOnChanges(): void {
    this.segmentos = [];
    this.marcas = [];
    this.etiquetas = [];
    this.extremo = null;
    this.hayHuecos = false;
    if (!this.puntos.length) return;

    const importeBase = this.puntos[0].aporteBaseMora;
    const totales = this.puntos.map(p => p.totalLiquidacionMora);
    const min = Math.min(importeBase, ...totales), max = Math.max(importeBase, ...totales);
    const margen = Math.max((max - min) * 0.18, 1);
    const inferior = Math.max(0, min - margen), superior = max + margen;
    const y = (valor: number) => 100 * (superior - valor) / (superior - inferior);
    this.baseY = y(importeBase);
    this.marcas = [superior, (inferior + superior) / 2, inferior].map(valor => ({ valor, y: y(valor) }));

    const inicio = Date.parse(this.puntos[0].fechaPago);
    const ultimaFechaConDatos = Date.parse(this.puntos[this.puntos.length - 1].fechaPago);
    const fechaSeleccionada = Date.parse(this.fechaPago);
    const fin = Number.isFinite(fechaSeleccionada) ? Math.max(fechaSeleccionada, ultimaFechaConDatos) : ultimaFechaConDatos;
    const centro = inicio + Math.floor((fin - inicio) / (2 * DIA_MS)) * DIA_MS;
    const x = (fecha: number) => fin === inicio ? 50 : 100 * (fecha - inicio) / (fin - inicio);
    this.etiquetas = [...new Set([inicio, centro, fin])].map(fecha => ({ fecha: new Date(fecha).toISOString().slice(0, 10), x: x(fecha) }));
    this.hayHuecos = ultimaFechaConDatos < fin;

    let tramo: CoordenadaMora[] = [];
    for (const punto of this.puntos) {
      const fecha = Date.parse(punto.fechaPago);
      const c = { fecha, x: x(fecha), y: y(punto.totalLiquidacionMora) };
      if (tramo.length && fecha - tramo[tramo.length - 1].fecha > DIA_MS) {
        this.agregarTramo(tramo);
        this.hayHuecos = true;
        tramo = [];
      }
      tramo.push(c);
      if (fecha === fechaSeleccionada) this.extremo = c;
    }
    this.agregarTramo(tramo);
  }

  private agregarTramo(tramo: CoordenadaMora[]): void {
    if (tramo.length < 2) return;
    const linea = tramo.map((c, i) => `${i ? 'L' : 'M'} ${c.x} ${c.y}`).join(' ');
    this.segmentos.push({ linea, area: `${linea} L ${tramo[tramo.length - 1].x} 100 L ${tramo[0].x} 100 Z` });
  }
}
