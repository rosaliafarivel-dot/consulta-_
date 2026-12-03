import { Component, Input } from '@angular/core';
import { AbstractControl } from '@angular/forms';

/**
 * Envoltorio de campo de formulario con etiqueta, pista y línea de error
 * accesible. Proyecta el control real (ion-input/ion-select/ion-textarea) vía
 * <ng-content>. Usa detección de cambios por defecto porque debe reaccionar al
 * estado `touched`/`invalid` del control durante la interacción.
 */
let uidFormField = 0;

@Component({
  standalone: false,
  selector: 'app-form-field',
  host: { '[class.ff-invalido]': 'invalido', '[attr.aria-invalid]': 'invalido ? "true" : null', '[attr.aria-describedby]': 'invalido ? errorId : null' },
  templateUrl: './form-field.component.html',
  styleUrls: ['./form-field.component.scss']
})
export class FormFieldComponent {
  @Input() label = '';
  @Input() control: AbstractControl | null = null;
  @Input() required = false;
  @Input() hint?: string;
  /** Mensaje de validación provisto por formularios con validación al enviar. */
  @Input() error: string | null = null;
  /** Mapa opcional para sobreescribir mensajes por clave de error. */
  @Input() mensajes?: Record<string, string>;

  /** Id estable para asociar la línea de error vía aria-describedby. */
  readonly errorId = `app-ff-error-${uidFormField++}`;

  private static readonly MENSAJES_DEFECTO: Record<string, (e: any) => string> = {
    required: () => 'Este campo es obligatorio',
    pattern: () => 'Formato inválido',
    minlength: (e) => `Mínimo ${e?.requiredLength} caracteres`,
    maxlength: (e) => `Máximo ${e?.requiredLength} caracteres`,
    min: (e) => `Valor mínimo ${e?.min}`,
    max: (e) => `Valor máximo ${e?.max}`,
    email: () => 'Correo inválido',
    ci: () => 'CI inválido (5–10 dígitos)',
    bp: () => 'Presión inválida (ej. 120/80)',
    rango: (e) => `Debe estar entre ${e?.min} y ${e?.max}`
  };

  /** true cuando el control está tocado y es inválido. */
  get invalido(): boolean {
    return !!this.error || !!(this.control && this.control.touched && this.control.invalid);
  }

  /** Alias semántico para consumidores que quieran leer el mismo estado. */
  get mostrarError(): boolean {
    return this.invalido;
  }

  /**
   * Devuelve el primer mensaje que corresponda al primer error presente,
   * dando prioridad al mapa `mensajes` provisto por el consumidor.
   */
  get errorTexto(): string | null {
    if (this.error) return this.error;
    if (!this.invalido || !this.control?.errors) {
      return null;
    }
    const errores = this.control.errors;
    for (const clave of Object.keys(errores)) {
      const override = this.mensajes?.[clave];
      if (override) {
        return override;
      }
      const generador = FormFieldComponent.MENSAJES_DEFECTO[clave];
      if (generador) {
        return generador(errores[clave]);
      }
    }
    return 'Valor inválido';
  }
}
