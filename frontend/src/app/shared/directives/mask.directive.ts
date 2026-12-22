import { Directive, ElementRef, HostListener, Input, Optional } from '@angular/core';
import { NgControl } from '@angular/forms';
import { sanearNombrePersona } from '../../core/utils/nombres-persona.util';

/**
 * Máscara de entrada para campos clínicos. Sanea el texto crudo y lo reescribe
 * tanto en el FormControl como en el elemento nativo para que Ionic refleje el
 * valor. Soporta:
 *   - 'ci': solo dígitos, máximo 10.
 *   - 'digitos': solo dígitos.
 *   - 'seprec': dígitos con una barra opcional para el año de matrícula.
 *   - 'patronal': números patronales separados por guiones.
 *   - 'decimal': monto con hasta dos decimales.
 *   - 'bp': dígitos y una sola '/', autoinsertada tras 3 dígitos → NNN/NNN.
 *   - 'mayusculas': texto en mayúsculas, conservando tildes y ñ.
 *   - 'letras': sólo letras y espacios, en mayúsculas.
 *   - 'nombre-persona': letras sin tilde, Ñ y espacios.
 *   - 'alfanumerico': letras, números y espacios, en mayúsculas.
 *   - 'correo': letras/números, punto y un único @.
 *   - 'codigo-registro': letras, dígitos, guion, barra y punto.
 * Escucha `ionInput` (web components de Ionic) e `input` (inputs nativos).
 */
@Directive({
  standalone: false,
  selector: '[appMask]'
})
export class MaskDirective {
  @Input('appMask') tipo: 'ci' | 'digitos' | 'bp' | 'seprec' | 'patronal' | 'decimal' | 'mayusculas' | 'letras' | 'nombre-persona' | 'alfanumerico' | 'correo' | 'codigo-registro' = 'ci';

  constructor(
    private readonly el: ElementRef<HTMLElement>,
    @Optional() private readonly ngControl: NgControl | null
  ) {}

  @HostListener('ionInput', ['$event'])
  @HostListener('input', ['$event'])
  onInput(event: Event): void {
    const bruto = this.leerValorCrudo(event);
    this.escribir(this.sanear(bruto));
  }

  private leerValorCrudo(event: Event): string {
    // ion-input entrega el valor en event.detail.value; input nativo en target.
    const detalle = (event as CustomEvent<{ value?: string | null }>).detail;
    if (detalle && typeof detalle.value === 'string') {
      return detalle.value;
    }
    const target = event.target as HTMLInputElement | { value?: string } | null;
    return target && typeof target.value === 'string' ? target.value : '';
  }

  private sanear(bruto: string): string {
    switch (this.tipo) {
      case 'bp': return this.sanearBp(bruto);
      case 'mayusculas': return bruto.toUpperCase();
      case 'letras': return this.sanearLetras(bruto);
      case 'nombre-persona': return sanearNombrePersona(bruto);
      case 'alfanumerico': return this.sanearAlfanumerico(bruto);
      case 'correo': return this.sanearCorreo(bruto);
      case 'digitos': return bruto.replace(/\D/g, '');
      case 'seprec': return this.sanearSeprec(bruto);
      case 'patronal': return bruto.replace(/[^\d-]/g, '').replace(/-{2,}/g, '-').slice(0, 30);
      case 'decimal': return this.sanearDecimal(bruto);
      case 'codigo-registro': return bruto.replace(/[^\p{L}0-9./-]/gu, '');
      default: return this.sanearCi(bruto);
    }
  }

  private sanearCi(bruto: string): string {
    return bruto.replace(/\D/g, '').slice(0, 10);
  }

  private sanearSeprec(bruto: string): string {
    const limpio = bruto.replace(/[^\d/]/g, '');
    const barra = limpio.indexOf('/');
    if (barra < 0) return limpio.slice(0, 12);
    const numero = limpio.slice(0, barra).slice(0, 12);
    const gestion = limpio.slice(barra + 1).replace(/\//g, '').slice(0, 4);
    return `${numero}/${gestion}`;
  }

  private sanearDecimal(bruto: string): string {
    const limpio = bruto.replace(/[^\d.,]/g, '').replace(',', '.');
    const punto = limpio.indexOf('.');
    if (punto < 0) return limpio.slice(0, 15);
    return `${limpio.slice(0, punto).slice(0, 12)}.${limpio.slice(punto + 1).replace(/\./g, '').slice(0, 2)}`;
  }

  private sanearBp(bruto: string): string {
    // Conservar dígitos y una sola barra.
    let limpio = bruto.replace(/[^\d/]/g, '');
    const primeraBarra = limpio.indexOf('/');
    if (primeraBarra !== -1) {
      // Eliminar barras adicionales después de la primera.
      limpio =
        limpio.slice(0, primeraBarra + 1) +
        limpio.slice(primeraBarra + 1).replace(/\//g, '');
    }

    if (limpio.includes('/')) {
      const [sysRaw, diaRaw = ''] = limpio.split('/');
      const sys = sysRaw.slice(0, 3);
      const dia = diaRaw.replace(/\D/g, '').slice(0, 3);
      return `${sys}/${dia}`;
    }

    // Sin barra: autoinsertar tras 3 dígitos si el usuario sigue escribiendo.
    if (limpio.length > 3) {
      return `${limpio.slice(0, 3)}/${limpio.slice(3, 6)}`;
    }
    return limpio;
  }

  private sanearLetras(bruto: string): string {
    return bruto.toUpperCase().replace(/[^\p{L}\s]/gu, '').replace(/\s{2,}/g, ' ');
  }

  private sanearAlfanumerico(bruto: string): string {
    return bruto.toUpperCase().replace(/[^\p{L}\d\s]/gu, '').replace(/\s{2,}/g, ' ');
  }

  private sanearCorreo(bruto: string): string {
    const limpio = bruto.toLowerCase().replace(/[^a-z0-9@.]/g, '');
    const [usuario, ...resto] = limpio.split('@');
    return resto.length ? `${usuario}@${resto.join('')}` : usuario;
  }

  private escribir(saneado: string): void {
    const control = this.ngControl?.control;
    const actual = control ? control.value : undefined;

    // Reflejar en el elemento nativo/host para que Ionic muestre el texto.
    this.reflejarEnElemento(saneado);

    // Evitar bucles: solo actualizar si cambió.
    if (control && actual !== saneado) {
      control.setValue(saneado, { emitEvent: true });
    }
  }

  private reflejarEnElemento(saneado: string): void {
    const host = this.el.nativeElement as HTMLElement & { value?: string };
    if (host && host.value !== saneado) {
      host.value = saneado;
    }
    // Para ion-input, el input interno puede necesitar sincronizarse también.
    const inputInterno = host?.querySelector?.('input') as HTMLInputElement | null;
    if (inputInterno && inputInterno.value !== saneado) {
      inputInterno.value = saneado;
    }
  }
}
