import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { EstadoPiezaDental, PiezaOdontograma } from '../../../core/models/odontologia.model';
import {
  CICLO_ESTADOS, CUADRANTE_INFERIOR_DERECHO, CUADRANTE_INFERIOR_IZQUIERDO,
  CUADRANTE_SUPERIOR_DERECHO, CUADRANTE_SUPERIOR_IZQUIERDO, ETIQUETA_ESTADO_PIEZA,
  NOMBRE_PIEZA, TIPO_PIEZA, TipoPieza,
} from './odontograma.constants';

/**
 * Odontograma de 32 piezas. Componente **presentacional**: no habla con el
 * backend. Recibe el arreglo disperso `[{ pieza, estado }]` tal como se guarda
 * en `cod_odontograma` y emite el arreglo nuevo en cada cambio, para que quien
 * lo use decida cuándo y cómo persistirlo.
 */
@Component({
  standalone: false,
  selector: 'app-odontograma',
  templateUrl: './odontograma.component.html',
  styleUrls: ['./odontograma.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OdontogramaComponent {
  /** Arreglo disperso: sólo las piezas tocadas. Las ausentes se asumen sanas. */
  @Input() piezas: PiezaOdontograma[] = [];
  @Input() soloLectura = false;
  @Input() mostrarLeyenda = true;
  @Input() mostrarAyuda = true;

  @Output() piezasChange = new EventEmitter<PiezaOdontograma[]>();

  readonly superiorDerecho = CUADRANTE_SUPERIOR_DERECHO;
  readonly superiorIzquierdo = CUADRANTE_SUPERIOR_IZQUIERDO;
  readonly inferiorDerecho = CUADRANTE_INFERIOR_DERECHO;
  readonly inferiorIzquierdo = CUADRANTE_INFERIOR_IZQUIERDO;
  readonly estadosDisponibles = CICLO_ESTADOS;
  readonly etiquetaEstado = ETIQUETA_ESTADO_PIEZA;

  estadoPieza(pieza: number): EstadoPiezaDental {
    return this.piezas.find(p => p.pieza === pieza)?.estado ?? 'sano';
  }

  claseColorPieza(pieza: number): string {
    return 'pieza-' + this.estadoPieza(pieza);
  }

  nombrePieza(pieza: number): string {
    return `${pieza} — ${NOMBRE_PIEZA[pieza]}`;
  }

  tipoPieza(pieza: number): TipoPieza {
    return TIPO_PIEZA[pieza];
  }

  ciclarPieza(pieza: number): void {
    if (this.soloLectura) return;

    const actual = this.estadoPieza(pieza);
    const siguiente = CICLO_ESTADOS[(CICLO_ESTADOS.indexOf(actual) + 1) % CICLO_ESTADOS.length];

    // Se reemplaza el arreglo entero (no se muta) para que OnPush lo detecte.
    const resto = this.piezas.filter(p => p.pieza !== pieza);
    const actualizado = [...resto, { pieza, estado: siguiente }].sort((a, b) => a.pieza - b.pieza);

    this.piezas = actualizado;
    this.piezasChange.emit(actualizado);
  }
}
