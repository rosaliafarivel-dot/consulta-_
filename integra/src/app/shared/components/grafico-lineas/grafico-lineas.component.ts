import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export interface PuntoGrafico { x: number; y: number; }

export interface SerieGrafico {
  nombre: string;
  puntos: PuntoGrafico[];
  /** Marca cada punto además de la línea (control clínico puntual). */
  conMarcadores?: boolean;
}

/** Línea de referencia de fondo (percentil OMS, rango normal…). */
export interface BandaGrafico {
  nombre: string;
  puntos: PuntoGrafico[];
  /** 0–1: las bandas centrales se dibujan más marcadas que las extremas. */
  enfasis?: number;
}

export interface EjeGrafico {
  min: number;
  max: number;
  etiqueta: string;
  /** Cantidad de marcas; por defecto 5. */
  marcas?: number;
  decimales?: number;
}

/**
 * Gráfico de líneas en SVG, sin librerías.
 *
 * El proyecto no tiene ninguna dependencia de charting y el presupuesto de
 * bundle es ajustado (2 MB inicial); una librería serían 150–300 KB para una
 * única forma: una serie del paciente sobre bandas de referencia.
 *
 * Las bandas son **contexto, no series**: van en un solo tono recesivo, y la
 * línea del paciente en el color de marca. Por eso no lleva leyenda de colores
 * cuando hay una sola serie — el título ya la nombra.
 */
@Component({
  standalone: false,
  selector: 'app-grafico-lineas',
  templateUrl: './grafico-lineas.component.html',
  styleUrls: ['./grafico-lineas.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GraficoLineasComponent {
  @Input() series: SerieGrafico[] = [];
  @Input() bandas: BandaGrafico[] = [];
  @Input() ejeX!: EjeGrafico;
  @Input() ejeY!: EjeGrafico;
  @Input() titulo = '';

  /** viewBox fijo: el SVG escala solo y el trazo se mantiene fino. */
  readonly ancho = 640;
  readonly alto = 360;
  readonly margen = { arriba: 12, derecha: 16, abajo: 40, izquierda: 48 };

  /** Punto bajo el cursor, para el crosshair. */
  activo: { x: number; y: number; px: number; py: number; serie: string } | null = null;

  get areaAncho(): number { return this.ancho - this.margen.izquierda - this.margen.derecha; }
  get areaAlto(): number { return this.alto - this.margen.arriba - this.margen.abajo; }

  px(x: number): number {
    const { min, max } = this.ejeX;
    const t = max === min ? 0 : (x - min) / (max - min);
    return this.margen.izquierda + t * this.areaAncho;
  }

  py(y: number): number {
    const { min, max } = this.ejeY;
    const t = max === min ? 0 : (y - min) / (max - min);
    return this.margen.arriba + (1 - t) * this.areaAlto;
  }

  ruta(puntos: PuntoGrafico[]): string {
    if (!puntos?.length) return '';
    return puntos
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${this.px(p.x).toFixed(1)},${this.py(p.y).toFixed(1)}`)
      .join(' ');
  }

  marcasX(): number[] { return this.marcas(this.ejeX); }
  marcasY(): number[] { return this.marcas(this.ejeY); }

  private marcas(eje: EjeGrafico): number[] {
    const cantidad = eje.marcas ?? 5;
    const paso = (eje.max - eje.min) / cantidad;
    return Array.from({ length: cantidad + 1 }, (_, i) => eje.min + i * paso);
  }

  etiqueta(valor: number, eje: EjeGrafico): string {
    return valor.toFixed(eje.decimales ?? 0);
  }

  opacidadBanda(banda: BandaGrafico): number {
    return 0.25 + (banda.enfasis ?? 0.5) * 0.45;
  }

  /** Resalta el punto medido más cercano al cursor. */
  alMover(evento: MouseEvent, svg: Element): void {
    const caja = svg.getBoundingClientRect();
    const xSvg = ((evento.clientX - caja.left) / caja.width) * this.ancho;

    let mejor: typeof this.activo = null;
    let distancia = Infinity;

    for (const serie of this.series) {
      for (const punto of serie.puntos) {
        const d = Math.abs(this.px(punto.x) - xSvg);
        if (d < distancia) {
          distancia = d;
          mejor = { x: punto.x, y: punto.y, px: this.px(punto.x), py: this.py(punto.y), serie: serie.nombre };
        }
      }
    }
    // Sólo engancha si el cursor está razonablemente cerca de un dato real.
    this.activo = distancia < 40 ? mejor : null;
  }

  alSalir(): void { this.activo = null; }
}
