import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import {
  ExamenOcular, FichaOftalmologica, LateralidadOcular,
} from '../../../core/models/ficha-especialidad.model';

/** Claves de `T` cuyo valor (ya sin `null`/`undefined`) es del tipo pedido. */
type ClavesDe<T, V> = { [K in keyof T]-?: NonNullable<T[K]> extends V ? K : never }[keyof T];

type CampoNumero = ClavesDe<FichaOftalmologica, number>;
type CampoBooleano = ClavesDe<FichaOftalmologica, boolean>;
/** `diagnosticoLateralidad` también es texto, pero sólo admite tres valores. */
type CampoTexto = Exclude<ClavesDe<FichaOftalmologica, string>, 'diagnosticoLateralidad'>;

/** Cuál de los dos exámenes anidados se está editando. */
type OjoExamen = 'examenOd' | 'examenOi';

interface SegmentoOcular {
  clave: keyof ExamenOcular;
  etiqueta: string;
}

/** Los 8 segmentos de `ExamenOcular`, del exterior hacia el fondo. */
const SEGMENTOS: SegmentoOcular[] = [
  { clave: 'parpados', etiqueta: 'Párpados' },
  { clave: 'conjuntiva', etiqueta: 'Conjuntiva' },
  { clave: 'cornea', etiqueta: 'Córnea' },
  { clave: 'iris', etiqueta: 'Iris' },
  { clave: 'pupila', etiqueta: 'Pupila' },
  { clave: 'cristalino', etiqueta: 'Cristalino' },
  { clave: 'retina', etiqueta: 'Retina' },
  { clave: 'fondoOjo', etiqueta: 'Fondo de ojo' }
];

/**
 * Ficha oftalmológica. Componente **presentacional**: no habla con el backend.
 * Casi todo el examen es por ojo, así que la plantilla se organiza en dos
 * columnas paralelas OD | OI (que colapsan a una en móvil) en vez de una lista
 * de campos con sufijos, ilegible en la práctica.
 *
 * Cada edición emite un objeto **nuevo** — incluidos los exámenes anidados —
 * para que `OnPush` la detecte acá y en la página que lo aloja.
 */
@Component({
  standalone: false,
  selector: 'app-ficha-oftalmologica',
  templateUrl: './ficha-oftalmologica.component.html',
  styleUrls: ['./ficha-oftalmologica.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FichaOftalmologicaComponent {
  @Input() datos: FichaOftalmologica = {};
  @Input() soloLectura = false;

  @Output() datosChange = new EventEmitter<FichaOftalmologica>();

  readonly segmentos = SEGMENTOS;

  editarTexto(campo: CampoTexto, valor: unknown): void {
    this.emitir({ [campo]: aTexto(valor) } as Partial<FichaOftalmologica>);
  }

  editarNumero(campo: CampoNumero, valor: unknown): void {
    this.emitir({ [campo]: aNumero(valor) } as Partial<FichaOftalmologica>);
  }

  editarBooleano(campo: CampoBooleano, valor: unknown): void {
    this.emitir({ [campo]: !!valor } as Partial<FichaOftalmologica>);
  }

  editarLateralidad(valor: unknown): void {
    const lateralidad = valor === 'od' || valor === 'oi' || valor === 'bilateral'
      ? (valor as LateralidadOcular)
      : null;
    this.emitir({ diagnosticoLateralidad: lateralidad });
  }

  valorExamen(ojo: OjoExamen, campo: keyof ExamenOcular): string | null {
    return this.datos[ojo]?.[campo] ?? null;
  }

  editarExamen(ojo: OjoExamen, campo: keyof ExamenOcular, valor: unknown): void {
    // También el objeto anidado se reemplaza entero, no se muta.
    const examen: ExamenOcular = { ...this.datos[ojo], [campo]: aTexto(valor) };
    this.emitir({ [ojo]: examen } as Partial<FichaOftalmologica>);
  }

  private emitir(parcial: Partial<FichaOftalmologica>): void {
    if (this.soloLectura) {
      return;
    }
    const actualizado: FichaOftalmologica = { ...this.datos, ...parcial };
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
