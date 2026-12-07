import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  forwardRef,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface OpcionGlassSelect {
  valor: any;
  etiqueta: string;
  subetiqueta?: string;
}

function normalizar(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

@Component({
  standalone: false,
  selector: 'app-alm-glass-select',
  templateUrl: './glass-select.component.html',
  styleUrls: ['./glass-select.component.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => GlassSelectComponent),
      multi: true,
    },
  ],
})
export class GlassSelectComponent implements ControlValueAccessor {
  @Input() opciones: OpcionGlassSelect[] = [];
  @Input() placeholder = 'Seleccione...';
  @Input() buscadorPlaceholder = 'Escribir para filtrar...';
  @Input() disabled = false;
  @Input() permitirNuevo = false;
  @Input() busquedaRemota = false;
  @Input() cargando = false;
  @Input() inputId = '';
  @Output() cambio = new EventEmitter<any>();
  @Output() buscarRemoto = new EventEmitter<string>();

  @ViewChild('buscadorInput') buscadorInput?: ElementRef<HTMLInputElement>;

  abierto = false;
  busqueda = '';
  valorActual: any = null;
  etiquetaCache = '';
  private timerRemoto?: ReturnType<typeof setTimeout>;

  private onChange: (val: any) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private hostRef: ElementRef<HTMLElement>) {}

  @HostListener('document:click', ['$event'])
  onDocumentoClick(event: MouseEvent): void {
    if (this.abierto && !this.hostRef.nativeElement.contains(event.target as Node)) {
      this.cerrar();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.abierto) this.cerrar();
  }

  get opcionSeleccionada(): OpcionGlassSelect | undefined {
    return this.opciones.find((o) => o.valor === this.valorActual);
  }

  get etiquetaMostrada(): string {
    if (this.opcionSeleccionada) return this.opcionSeleccionada.etiqueta;
    if (this.valorActual !== null && this.valorActual !== undefined && this.valorActual !== '' && this.etiquetaCache) {
      return this.etiquetaCache;
    }
    if (this.permitirNuevo && this.valorActual) return String(this.valorActual);
    return this.placeholder;
  }

  get mostrarCrearNuevo(): boolean {
    if (!this.permitirNuevo) return false;
    const texto = this.busqueda.trim();
    if (!texto) return false;
    const norm = normalizar(texto);
    return !this.opciones.some((o) => normalizar(o.etiqueta) === norm);
  }

  seleccionarNuevo(): void {
    const texto = this.busqueda.trim();
    if (!texto) return;
    this.seleccionar({ valor: texto, etiqueta: texto });
  }

  get opcionesFiltradas(): OpcionGlassSelect[] {
    if (this.busquedaRemota) return this.opciones;
    const q = normalizar(this.busqueda);
    if (!q) return this.opciones;
    return this.opciones.filter(
      (o) => normalizar(o.etiqueta).includes(q) || normalizar(o.subetiqueta).includes(q),
    );
  }

  // El padre recrea las opciones al perder foco el buscador. Mantener el
  // botón en el DOM permite completar el clic sobre la opción elegida.
  identificar(_: number, opcion: OpcionGlassSelect): unknown {
    return opcion.valor;
  }

  onBusquedaChange(valor: string): void {
    this.busqueda = valor;
    if (!this.busquedaRemota) return;
    clearTimeout(this.timerRemoto);
    this.timerRemoto = setTimeout(() => {
      this.buscarRemoto.emit(this.busqueda.trim());
    }, 220);
  }

  writeValue(value: any): void {
    this.valorActual = value;
  }

  registerOnChange(fn: (val: any) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  alternar(): void {
    if (this.disabled) return;
    if (this.abierto) {
      this.cerrar();
    } else {
      this.abierto = true;
      this.busqueda = '';
      setTimeout(() => this.buscadorInput?.nativeElement?.focus(), 0);
    }
  }

  cerrar(): void {
    clearTimeout(this.timerRemoto);
    this.abierto = false;
    this.onTouched();
  }

  seleccionar(op: OpcionGlassSelect): void {
    this.valorActual = op.valor;
    this.etiquetaCache = op.etiqueta;
    this.onChange(op.valor);
    this.cambio.emit(op.valor);
    this.cerrar();
  }
}
