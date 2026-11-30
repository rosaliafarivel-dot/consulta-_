import { Injectable, signal, computed, NgZone } from '@angular/core';

export type Dispositivo = 'telefono' | 'tablet' | 'escritorio';

/**
 * Fuente única de verdad para el tamaño de pantalla. Los breakpoints coinciden
 * con los tokens --bp-sm (768) / --bp-md (1024) de variables.scss.
 * Expone signals para que el shell decida rail / drawer / tabs.
 */
@Injectable({ providedIn: 'root' })
export class BreakpointService {
  private readonly consultaTablet = window.matchMedia('(min-width: 768px)');
  private readonly consultaEscritorio = window.matchMedia('(min-width: 1024px)');

  private readonly _esTablet = signal(this.consultaTablet.matches);
  private readonly _esEscritorio = signal(this.consultaEscritorio.matches);

  /** 'telefono' < 768px · 'tablet' 768–1023px · 'escritorio' ≥1024px */
  readonly dispositivo = computed<Dispositivo>(() => {
    if (this._esEscritorio()) return 'escritorio';
    if (this._esTablet()) return 'tablet';
    return 'telefono';
  });

  readonly esTelefono = computed(() => this.dispositivo() === 'telefono');
  readonly esTablet = computed(() => this.dispositivo() === 'tablet');
  readonly esEscritorio = computed(() => this.dispositivo() === 'escritorio');
  /** true en tablet y escritorio: hay espacio para lista+detalle lado a lado */
  readonly esAncho = computed(() => this.dispositivo() !== 'telefono');

  constructor(private zone: NgZone) {
    this.consultaTablet.addEventListener('change', e =>
      this.zone.run(() => this._esTablet.set(e.matches)));
    this.consultaEscritorio.addEventListener('change', e =>
      this.zone.run(() => this._esEscritorio.set(e.matches)));
  }
}
