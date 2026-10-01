import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import {
  BandaGrafico, EjeGrafico, PuntoGrafico, SerieGrafico,
} from '../grafico-lineas/grafico-lineas.component';
import {
  curvaPercentil, FilaLms, filaParaX, percentilDesdeZ, zScoreLms,
} from '../../../core/utils/antropometria.util';

/** Percentiles que se dibujan de fondo, con su z correspondiente. */
const BANDAS_Z = [
  { nombre: 'P3', z: -1.881, enfasis: 0.2 },
  { nombre: 'P15', z: -1.036, enfasis: 0.45 },
  { nombre: 'P50', z: 0, enfasis: 1 },
  { nombre: 'P85', z: 1.036, enfasis: 0.45 },
  { nombre: 'P97', z: 1.881, enfasis: 0.2 },
];

/**
 * Curva de crecimiento: las mediciones del paciente sobre las bandas de
 * percentil de la OMS.
 *
 * Recibe la tabla LMS ya cargada (la página decide cuál según indicador y sexo)
 * y deriva de ella las bandas, en vez de traer un archivo por percentil.
 */
@Component({
  standalone: false,
  selector: 'app-curva-crecimiento',
  templateUrl: './curva-crecimiento.component.html',
  styleUrls: ['./curva-crecimiento.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CurvaCrecimientoComponent implements OnChanges {
  @Input() titulo = '';
  @Input() etiquetaX = 'Edad (meses)';
  @Input() etiquetaY = '';
  @Input() decimalesY = 1;
  /** Tabla LMS de la OMS para el indicador y sexo del paciente. */
  @Input() tabla: FilaLms[] = [];
  /** Mediciones del paciente: x = edad en meses (o talla), y = la medida. */
  @Input() mediciones: PuntoGrafico[] = [];

  series: SerieGrafico[] = [];
  bandas: BandaGrafico[] = [];
  ejeX!: EjeGrafico;
  ejeY!: EjeGrafico;

  /** Lectura de la última medición: lo que el pediatra mira primero. */
  ultimoZ: number | null = null;
  ultimoPercentil: number | null = null;

  ngOnChanges(): void {
    if (!this.tabla?.length) {
      this.series = [];
      this.bandas = [];
      return;
    }

    this.bandas = BANDAS_Z.map(b => ({
      nombre: b.nombre,
      enfasis: b.enfasis,
      puntos: curvaPercentil(this.tabla, b.z),
    }));

    const puntos = [...(this.mediciones ?? [])].sort((a, b) => a.x - b.x);
    this.series = puntos.length ? [{ nombre: 'Paciente', puntos }] : [];

    this.calcularEjes(puntos);
    this.calcularUltimo(puntos);
  }

  private calcularEjes(puntos: PuntoGrafico[]): void {
    const xs = this.tabla.map(f => f.x);
    this.ejeX = {
      min: Math.min(...xs),
      max: Math.max(...xs),
      etiqueta: this.etiquetaX,
      marcas: 6,
    };

    // El eje Y cubre las bandas extremas y, si el paciente se sale, también a él.
    const valores: number[] = [];
    this.bandas.forEach(b => b.puntos.forEach(p => valores.push(p.y)));
    puntos.forEach(p => valores.push(p.y));
    const min = Math.min(...valores);
    const max = Math.max(...valores);
    const aire = (max - min) * 0.05;
    this.ejeY = {
      min: Math.max(0, Math.floor(min - aire)),
      max: Math.ceil(max + aire),
      etiqueta: this.etiquetaY,
      marcas: 5,
      decimales: this.decimalesY === 0 ? 0 : 1,
    };
  }

  private calcularUltimo(puntos: PuntoGrafico[]): void {
    const ultimo = puntos[puntos.length - 1];
    const fila = ultimo ? filaParaX(this.tabla, ultimo.x) : null;
    if (!ultimo || !fila) {
      this.ultimoZ = null;
      this.ultimoPercentil = null;
      return;
    }
    this.ultimoZ = zScoreLms(ultimo.y, fila);
    this.ultimoPercentil = percentilDesdeZ(this.ultimoZ);
  }

  /** El z-score es lo que decide si hay que actuar; el texto lo dice, no el color. */
  get lecturaZ(): string {
    if (this.ultimoZ === null) return '';
    if (this.ultimoZ < -3) return 'Muy por debajo de lo esperado';
    if (this.ultimoZ < -2) return 'Por debajo de lo esperado';
    if (this.ultimoZ > 3) return 'Muy por encima de lo esperado';
    if (this.ultimoZ > 2) return 'Por encima de lo esperado';
    return 'Dentro de lo esperado';
  }

  get tonoZ(): 'success' | 'warning' | 'danger' {
    if (this.ultimoZ === null) return 'success';
    const abs = Math.abs(this.ultimoZ);
    if (abs > 3) return 'danger';
    if (abs > 2) return 'warning';
    return 'success';
  }
}
