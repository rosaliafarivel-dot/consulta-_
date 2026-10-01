import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FichaGinecologica } from '../../../core/models/ficha-especialidad.model';

/**
 * Claves de `FichaGinecologica` cuyo valor (ya sin `null`/`undefined`) es del
 * tipo pedido. Evita escribir a mano tres uniones de nombres de campo que se
 * desincronizarían del modelo en cuanto éste cambie.
 */
type ClavesDe<T, V> = { [K in keyof T]-?: NonNullable<T[K]> extends V ? K : never }[keyof T];

type CampoNumero = ClavesDe<FichaGinecologica, number>;
type CampoBooleano = ClavesDe<FichaGinecologica, boolean>;
type CampoTexto = ClavesDe<FichaGinecologica, string>;

/**
 * Ficha ginecológica. Componente **presentacional**: no habla con el backend.
 * Recibe el objeto tal como se guarda y, en cada edición, emite un objeto
 * **nuevo** (nunca muta el recibido) para que `OnPush` lo detecte tanto acá
 * como en la página que lo aloja.
 */
@Component({
  standalone: false,
  selector: 'app-ficha-ginecologica',
  templateUrl: './ficha-ginecologica.component.html',
  styleUrls: ['./ficha-ginecologica.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FichaGinecologicaComponent {
  @Input() datos: FichaGinecologica = {};
  @Input() soloLectura = false;

  @Output() datosChange = new EventEmitter<FichaGinecologica>();

  editarTexto(campo: CampoTexto, valor: unknown): void {
    this.emitir({ [campo]: aTexto(valor) } as Partial<FichaGinecologica>);
  }

  editarNumero(campo: CampoNumero, valor: unknown): void {
    this.emitir({ [campo]: aNumero(valor) } as Partial<FichaGinecologica>);
  }

  editarBooleano(campo: CampoBooleano, valor: unknown): void {
    this.emitir({ [campo]: !!valor } as Partial<FichaGinecologica>);
  }

  /**
   * Al marcar que no hay menopausia, la edad deja de tener sentido: se limpia
   * en la misma emisión para no dejar un dato huérfano guardado.
   */
  editarMenopausia(valor: unknown): void {
    const menopausia = !!valor;
    this.emitir(menopausia ? { menopausia } : { menopausia, edadMenopausia: null });
  }

  private emitir(parcial: Partial<FichaGinecologica>): void {
    if (this.soloLectura) {
      return;
    }
    // Objeto nuevo, no mutación: es lo que hace que OnPush se entere.
    const actualizado: FichaGinecologica = { ...this.datos, ...parcial };
    this.datos = actualizado;
    this.datosChange.emit(actualizado);
  }
}

/** Un campo vacío se guarda como `null`, no como cadena vacía. */
function aTexto(valor: unknown): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  const texto = String(valor);
  return texto === '' ? null : texto;
}

/** `ion-input[type=number]` puede devolver cadena; se normaliza acá. */
function aNumero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const numero = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : null;
}
