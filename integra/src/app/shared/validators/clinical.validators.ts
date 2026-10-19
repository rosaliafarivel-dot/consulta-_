import { AbstractControl, ValidatorFn, ValidationErrors } from '@angular/forms';

/**
 * Validadores y utilidades clínicas reutilizables.
 * Los validadores tratan el valor vacío como válido: la obligatoriedad se
 * delega a `Validators.required` para no duplicar responsabilidades.
 */

function estaVacio(valor: unknown): boolean {
  return valor === null || valor === undefined || valor === '';
}

/** Cédula de identidad: 5 a 10 dígitos. */
export function ciValidator(): ValidatorFn {
  const patron = /^\d{5,10}$/;
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = control.value;
    if (estaVacio(valor)) {
      return null;
    }
    return patron.test(String(valor)) ? null : { ci: true };
  };
}

/**
 * Presión arterial en formato "sys/dia".
 * Válida si sys 60–260, dia 30–160 y sys > dia.
 */
export function bpValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = control.value;
    if (estaVacio(valor)) {
      return null;
    }
    const partes = String(valor).split('/');
    if (partes.length !== 2) {
      return { bp: true };
    }
    const sys = Number(partes[0]);
    const dia = Number(partes[1]);
    if (
      !Number.isFinite(sys) ||
      !Number.isFinite(dia) ||
      partes[0].trim() === '' ||
      partes[1].trim() === ''
    ) {
      return { bp: true };
    }
    const valido = sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160 && sys > dia;
    return valido ? null : { bp: true };
  };
}

/** Valor numérico dentro del rango cerrado [min, max]. */
export function rangoNumerico(min: number, max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = control.value;
    if (estaVacio(valor)) {
      return null;
    }
    const num = Number(valor);
    if (!Number.isFinite(num)) {
      return { rango: { min, max } };
    }
    return num >= min && num <= max ? null : { rango: { min, max } };
  };
}

export type SeveridadVital = 'normal' | 'advertencia' | 'critico';

/**
 * Clasifica un signo vital adulto en normal / advertencia / crítico según
 * umbrales clínicos razonables. `valor` fuera de rango o no numérico se
 * considera crítico por seguridad.
 */
export function clasificarVital(
  tipo: 'temp' | 'fc' | 'fr' | 'sato2' | 'pas' | 'pad',
  valor: number
): SeveridadVital {
  if (!Number.isFinite(valor)) {
    return 'critico';
  }

  switch (tipo) {
    case 'temp':
      if (valor >= 36 && valor <= 37.5) return 'normal';
      if ((valor >= 35 && valor < 36) || (valor > 37.5 && valor <= 38.5)) return 'advertencia';
      return 'critico';

    case 'fc':
      if (valor >= 60 && valor <= 100) return 'normal';
      if ((valor >= 50 && valor <= 59) || (valor >= 101 && valor <= 120)) return 'advertencia';
      return 'critico';

    case 'fr':
      if (valor >= 12 && valor <= 20) return 'normal';
      if ((valor >= 8 && valor <= 11) || (valor >= 21 && valor <= 28)) return 'advertencia';
      return 'critico';

    case 'sato2':
      if (valor >= 95) return 'normal';
      if (valor >= 90 && valor <= 94) return 'advertencia';
      return 'critico';

    case 'pas':
      if (valor >= 90 && valor <= 139) return 'normal';
      if ((valor >= 140 && valor <= 159) || (valor >= 80 && valor <= 89)) return 'advertencia';
      return 'critico';

    case 'pad':
      if (valor >= 60 && valor <= 89) return 'normal';
      if ((valor >= 90 && valor <= 99) || (valor >= 50 && valor <= 59)) return 'advertencia';
      return 'critico';

    default:
      return 'critico';
  }
}
