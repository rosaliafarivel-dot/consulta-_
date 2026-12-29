import {
  ChangeDetectorRef, Component, ElementRef, EventEmitter, forwardRef, Input, OnChanges, OnDestroy, Output, ViewChild
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface OpcionBuscable {
  valor: any;
  etiqueta: string;
  /** Segunda línea más pequeña (área, CI…). También entra en la búsqueda. */
  detalle?: string | null;
}

const quitarAcentos = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Lista desplegable con buscador, para catálogos largos (cientos de custodios). Se usa con ngModel:
 *   <app-select-buscable [(ngModel)]="id" [opciones]="opciones" textoVacio="Todos"></app-select-buscable>
 *
 * El desplegable se dibuja colgado de <body>: las tarjetas de INTEGRA tienen `backdrop-filter` y
 * `overflow: hidden`, que recortarían o descolocarían un panel posicionado dentro de ellas.
 * Muestra como máximo `maxVisibles` coincidencias. Con `null` muestra toda la lista.
 */
@Component({
  standalone: false,
  selector: 'app-select-buscable',
  templateUrl: './select-buscable.component.html',
  styleUrls: ['./select-buscable.component.scss'],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectBuscableComponent), multi: true }]
})
export class SelectBuscableComponent implements ControlValueAccessor, OnChanges, OnDestroy {
  @Input() opciones: OpcionBuscable[] = [];
  @Input() placeholder = 'Seleccionar…';
  @Input() placeholderBusqueda = 'Escriba para buscar…';
  /** Texto de una primera opción que vale `null` (p. ej. «Todos»). Sin él no hay opción vacía. */
  @Input() textoVacio: string | null = null;
  @Input() maxVisibles: number | null = 50;
  @Input() mostrarEtiquetasCompletas = false;
  /** Busca palabra por palabra y muestra primero lo que empieza con lo escrito. Para catálogos como el CIE-10. */
  @Input() porPalabras = false;
  @Input() disabled = false;
  @Input() ariaLabel = '';
  @Output() cambio = new EventEmitter<any>();

  @ViewChild('disparador') disparador?: ElementRef<HTMLButtonElement>;
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  @ViewChild('entrada') entrada?: ElementRef<HTMLInputElement>;

  abierto = false;
  valor: any = null;
  visibles: OpcionBuscable[] = [];
  hayMas = false;
  indiceActivo = 0;
  estilo: Record<string, string> = {};

  private busqueda = '';
  private alCambiar: (v: any) => void = () => {};
  private alTocar: () => void = () => {};
  private escuchando = false;

  constructor(private cdr: ChangeDetectorRef) {}

  ngOnChanges(): void { if (this.abierto) this.recalcular(); }

  ngOnDestroy(): void { this.dejarDeEscuchar(); }

  get etiquetaActual(): string {
    if (this.valor === null || this.valor === undefined) return this.textoVacio ?? '';
    return this.opciones.find(o => o.valor === this.valor)?.etiqueta ?? '';
  }

  // ── ControlValueAccessor ──
  writeValue(v: any): void { this.valor = v ?? null; this.cdr.markForCheck(); }
  registerOnChange(fn: (v: any) => void): void { this.alCambiar = fn; }
  registerOnTouched(fn: () => void): void { this.alTocar = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; this.cdr.markForCheck(); }

  // ── Abrir / cerrar ──
  alternar(): void { this.abierto ? this.cerrar() : this.abrir(); }

  abrir(): void {
    if (this.disabled) return;
    this.busqueda = '';
    this.recalcular();
    const actual = this.visibles.findIndex(o => o.valor === this.valor);
    this.indiceActivo = actual >= 0 ? actual : 0;
    this.abierto = true;
    this.cdr.detectChanges();
    // Se cuelga de <body> para escapar de los contenedores con backdrop-filter / overflow.
    const panel = this.panel?.nativeElement;
    if (panel) document.body.appendChild(panel);
    this.posicionar();
    this.escuchar();
    this.entrada?.nativeElement.focus();
    this.desplazarAlActivo();
  }

  cerrar(devolverFoco = false): void {
    if (!this.abierto) return;
    this.abierto = false;
    this.dejarDeEscuchar();
    this.alTocar();
    this.cdr.markForCheck();
    if (devolverFoco) this.disparador?.nativeElement.focus();
  }

  elegir(o: OpcionBuscable): void {
    if (this.disabled) return;
    this.valor = o.valor ?? null;
    this.alCambiar(this.valor);
    this.cambio.emit(this.valor);
    this.cerrar(true);
  }
  identificarOpcion(_indice: number, opcion: OpcionBuscable): any { return opcion.valor; }

  // ── Búsqueda y teclado ──
  alEscribir(texto: string): void {
    this.busqueda = texto;
    this.recalcular();
    this.indiceActivo = 0;
    this.cdr.detectChanges();
    this.posicionar();
    this.desplazarAlActivo();
  }

  teclas(ev: KeyboardEvent): void {
    switch (ev.key) {
      case 'ArrowDown': ev.preventDefault(); this.moverActivo(1); break;
      case 'ArrowUp': ev.preventDefault(); this.moverActivo(-1); break;
      case 'Enter': ev.preventDefault(); if (this.visibles[this.indiceActivo]) this.elegir(this.visibles[this.indiceActivo]); break;
      case 'Escape': ev.preventDefault(); this.cerrar(true); break;
      case 'Tab': this.cerrar(); break;
    }
  }

  private moverActivo(delta: number): void {
    if (!this.visibles.length) return;
    this.indiceActivo = (this.indiceActivo + delta + this.visibles.length) % this.visibles.length;
    this.cdr.detectChanges();
    this.desplazarAlActivo();
  }

  private desplazarAlActivo(): void {
    this.panel?.nativeElement.querySelector('.sb__opcion--activa')?.scrollIntoView({ block: 'nearest' });
  }

  private recalcular(): void {
    const q = quitarAcentos(this.busqueda.trim());
    const lista: OpcionBuscable[] = [];
    if (this.textoVacio !== null && (!q || quitarAcentos(this.textoVacio).includes(q))) lista.push({ valor: null, etiqueta: this.textoVacio });
    let coincidencias = 0;
    this.hayMas = false;
    for (const o of this.porPalabras && q ? this.ordenadasPorPalabras(q) : this.opciones) {
      if (q && !this.porPalabras && !quitarAcentos(`${o.etiqueta} ${o.detalle ?? ''}`).includes(q)) continue;
      if (this.maxVisibles !== null && coincidencias >= this.maxVisibles) { this.hayMas = true; break; }
      lista.push(o);
      coincidencias++;
    }
    this.visibles = lista;
  }

  private ordenadasPorPalabras(q: string): OpcionBuscable[] {
    const palabras = q.split(/\s+/);
    const primero: OpcionBuscable[] = [], despues: OpcionBuscable[] = [];
    for (const o of this.opciones) {
      const texto = quitarAcentos(`${o.etiqueta} ${o.detalle ?? ''}`);
      if (!palabras.every(p => texto.includes(p))) continue;
      const separado = ` ${texto.replace(/[^a-z0-9.]+/g, ' ')}`;
      (palabras.every(p => separado.includes(` ${p}`)) ? primero : despues).push(o);
    }
    return [...primero, ...despues];
  }

  // ── Posición del panel ──
  private posicionar = (): void => {
    const campo = this.disparador?.nativeElement;
    if (!campo || !this.abierto) return;
    const r = campo.getBoundingClientRect();
    const abajo = window.innerHeight - r.bottom;
    const arriba = r.top;
    const haciaAbajo = abajo >= 260 || abajo >= arriba;
    const espacio = Math.max(160, (haciaAbajo ? abajo : arriba) - 12);
    const anchoMinimo = this.mostrarEtiquetasCompletas ? 480 : 220;
    const ancho = Math.min(Math.max(anchoMinimo, r.width), window.innerWidth - 16);
    const borde = haciaAbajo ? r.bottom : window.innerHeight - r.top;
    this.estilo = {
      left: `${Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8))}px`,
      width: `${ancho}px`,
      maxHeight: `${Math.min(360, espacio)}px`,
      [haciaAbajo ? 'top' : 'bottom']: `${Math.max(8, borde + 4)}px`,
    };
    this.cdr.detectChanges();
  };

  private alPulsarFuera = (ev: Event): void => {
    const t = ev.target as Node;
    if (this.panel?.nativeElement.contains(t) || this.disparador?.nativeElement.contains(t)) return;
    this.cerrar();
  };

  private alDesplazar = (ev: Event): void => {
    if (this.panel?.nativeElement.contains(ev.target as Node)) return; // desplazar la propia lista no reubica
    this.posicionar();
  };

  private escuchar(): void {
    if (this.escuchando) return;
    this.escuchando = true;
    document.addEventListener('mousedown', this.alPulsarFuera, true);
    document.addEventListener('touchstart', this.alPulsarFuera, true);
    document.addEventListener('scroll', this.alDesplazar, true);
    window.addEventListener('resize', this.posicionar);
  }

  private dejarDeEscuchar(): void {
    if (!this.escuchando) return;
    this.escuchando = false;
    document.removeEventListener('mousedown', this.alPulsarFuera, true);
    document.removeEventListener('touchstart', this.alPulsarFuera, true);
    document.removeEventListener('scroll', this.alDesplazar, true);
    window.removeEventListener('resize', this.posicionar);
  }
}
