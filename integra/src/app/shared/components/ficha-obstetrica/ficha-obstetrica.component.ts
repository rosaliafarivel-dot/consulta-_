import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter, OnChanges } from '@angular/core';
import { FichaObstetrica } from '../../../core/models/ficha-especialidad.model';
import { PuntoGrafico, EjeGrafico, SerieGrafico } from '../grafico-lineas/grafico-lineas.component';
import {
  calcularEdadGestacional, calcularFpp, formatearEdadGestacional,
} from '../../../core/utils/obstetricia.util';

/**
 * Ficha obstétrica: antecedentes, embarazo actual y el control prenatal de hoy.
 *
 * Presentacional: no persiste nada. La edad gestacional y la FPP que muestra son
 * sólo para el médico mientras tipea — al guardar, el servidor las recalcula.
 */
@Component({
  standalone: false,
  selector: 'app-ficha-obstetrica',
  templateUrl: './ficha-obstetrica.component.html',
  styleUrls: ['./ficha-obstetrica.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FichaObstetricaComponent implements OnChanges {
  @Input() datos: FichaObstetrica = {};
  @Output() datosChange = new EventEmitter<FichaObstetrica>();

  /** Controles anteriores del embarazo, para la curva de evolución. */
  @Input() controlesPrevios: FichaObstetrica[] = [];

  readonly tiposEmbarazo = ['Único', 'Gemelar', 'Múltiple'];
  readonly presentaciones = ['Cefálica', 'Podálica', 'Transversa', 'No determinada'];

  edadGestacional = '—';
  fpp = '—';

  serieAlturaUterina: SerieGrafico[] = [];
  ejeX: EjeGrafico = { min: 12, max: 42, etiqueta: 'Edad gestacional (semanas)', marcas: 6 };
  ejeY: EjeGrafico = { min: 10, max: 40, etiqueta: 'Altura uterina (cm)', marcas: 5 };

  ngOnChanges(): void {
    const eg = calcularEdadGestacional(this.datos.fum);
    this.edadGestacional = formatearEdadGestacional(eg);
    const fpp = calcularFpp(this.datos.fum);
    this.fpp = fpp ? fpp.toISOString().slice(0, 10) : '—';
    this.armarCurva();
  }

  /**
   * La curva sale de los controles anteriores: cada ficha guardada es un control,
   * así que no hace falta una tabla aparte de mediciones.
   */
  private armarCurva(): void {
    const puntos: PuntoGrafico[] = (this.controlesPrevios ?? [])
      .filter(c => c.edadGestacionalSemanas != null && c.alturaUterina != null)
      .map(c => ({ x: c.edadGestacionalSemanas as number, y: c.alturaUterina as number }))
      .sort((a, b) => a.x - b.x);

    this.serieAlturaUterina = puntos.length ? [{ nombre: 'Altura uterina', puntos }] : [];
  }

  /** Con OnPush hay que emitir un objeto nuevo, no mutar el que llegó. */
  actualizar<K extends keyof FichaObstetrica>(campo: K, valor: FichaObstetrica[K]): void {
    this.datos = { ...this.datos, [campo]: valor };
    if (campo === 'fum') this.ngOnChanges();
    this.datosChange.emit(this.datos);
  }
}
