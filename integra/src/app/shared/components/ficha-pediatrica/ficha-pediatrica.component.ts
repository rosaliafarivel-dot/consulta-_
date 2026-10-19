import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FichaPediatrica } from '../../../core/models/ficha-especialidad.model';
import { PuntoGrafico } from '../grafico-lineas/grafico-lineas.component';
import { FilaLms } from '../../../core/utils/antropometria.util';

/** Una medición antropométrica de la historia del niño. */
export interface MedicionAntropometrica {
  fecha: string;
  edadMeses: number;
  peso?: number | null;
  talla?: number | null;
  perimetroCefalico?: number | null;
  imc?: number | null;
}

/** Tablas OMS ya resueltas por la página según el sexo del paciente. */
export interface TablasOms {
  pesoEdad: FilaLms[];
  tallaEdad: FilaLms[];
  imcEdad: FilaLms[];
  pcEdad: FilaLms[];
}

interface Curva {
  clave: string;
  titulo: string;
  etiquetaY: string;
  tabla: FilaLms[];
  puntos: PuntoGrafico[];
}

/**
 * Ficha pediátrica: crecimiento, desarrollo, nutrición, inmunizaciones y
 * antecedentes perinatales.
 *
 * La antropometría no se edita acá: se toma en signos vitales y se guarda en la
 * nota de consulta. Esta ficha la **grafica** contra las bandas OMS.
 */
@Component({
  standalone: false,
  selector: 'app-ficha-pediatrica',
  templateUrl: './ficha-pediatrica.component.html',
  styleUrls: ['./ficha-pediatrica.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FichaPediatricaComponent implements OnChanges {
  @Input() datos: FichaPediatrica = {};
  @Output() datosChange = new EventEmitter<FichaPediatrica>();

  @Input() mediciones: MedicionAntropometrica[] = [];
  @Input() tablas: TablasOms | null = null;
  /** Responsable del niño, resuelto desde el padrón. */
  @Input() responsable: { nombre: string; parentesco: string } | null = null;
  /** Vacunas aplicadas vs. requeridas; null cuando no se puede verificar. */
  @Input() inmunizaciones: { vacuna: string; aplicadas: number; requeridas: number }[] | null = null;

  curvas: Curva[] = [];
  curvaActiva = 'pesoEdad';

  ngOnChanges(): void {
    if (!this.tablas) {
      this.curvas = [];
      return;
    }
    const puntos = (clave: keyof MedicionAntropometrica) => this.mediciones
      .filter(m => m[clave] != null)
      .map(m => ({ x: m.edadMeses, y: m[clave] as number }));

    this.curvas = [
      { clave: 'pesoEdad', titulo: 'Peso para la edad', etiquetaY: 'Peso (kg)', tabla: this.tablas.pesoEdad, puntos: puntos('peso') },
      { clave: 'tallaEdad', titulo: 'Talla para la edad', etiquetaY: 'Talla (cm)', tabla: this.tablas.tallaEdad, puntos: puntos('talla') },
      { clave: 'imcEdad', titulo: 'IMC para la edad', etiquetaY: 'IMC (kg/m²)', tabla: this.tablas.imcEdad, puntos: puntos('imc') },
      { clave: 'pcEdad', titulo: 'Perímetro cefálico para la edad', etiquetaY: 'PC (cm)', tabla: this.tablas.pcEdad, puntos: puntos('perimetroCefalico') },
    ];
  }

  get curva(): Curva | undefined {
    return this.curvas.find(c => c.clave === this.curvaActiva);
  }

  actualizar<K extends keyof FichaPediatrica>(campo: K, valor: FichaPediatrica[K]): void {
    this.datos = { ...this.datos, [campo]: valor };
    this.datosChange.emit(this.datos);
  }

  faltantes(inm: { aplicadas: number; requeridas: number }): number {
    return Math.max(0, inm.requeridas - inm.aplicadas);
  }
}
