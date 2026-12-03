import { Injectable, signal, NgZone } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { StorageService } from './storage.service';

export type Tema = 'claro' | 'oscuro' | 'auto';

const TEMA_KEY = 'integra_tema';
const CLASE_OSCURO = 'ion-palette-dark';

/**
 * Controla el modo claro/oscuro de forma determinista alternando la clase
 * `.ion-palette-dark` en <html> (que activa tanto los tokens --* oscuros de
 * variables.scss como dark.class.css de Ionic). Persiste vía StorageService.
 * En modo 'auto' sigue la preferencia del sistema. También sincroniza el
 * <meta name="theme-color"> y la StatusBar nativa (glass translúcido) con
 * el tema activo.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly consultaOscuro = window.matchMedia('(prefers-color-scheme: dark)');
  readonly tema = signal<Tema>(this.leerPreferencia());
  readonly oscuroActivo = signal<boolean>(false);

  constructor(private storage: StorageService, private zone: NgZone) {
    this.consultaOscuro.addEventListener('change', () => {
      if (this.tema() === 'auto') this.zone.run(() => this.aplicar());
    });
  }

  /** Llamar una vez al arrancar la app (APP_INITIALIZER o AppComponent). */
  inicializar(): void {
    if (Capacitor.isNativePlatform()) {
      // El status bar se dibuja transparente sobre el contenido; el app-bar
      // (glass) ya reserva var(--safe-top) para no quedar tapado.
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
    }
    this.aplicar();
  }

  establecer(tema: string): void {
    if (tema !== 'claro' && tema !== 'oscuro' && tema !== 'auto') return;
    this.tema.set(tema);
    try { this.storage.guardar(TEMA_KEY, tema); } catch { /* El tema sigue activo durante esta sesión. */ }
    this.aplicar();
  }

  /** Alterna claro ↔ oscuro (ignora 'auto'). */
  alternar(): void {
    this.establecer(this.oscuroActivo() ? 'claro' : 'oscuro');
  }

  aplicarPaletaIntegra(activa: boolean): void {
    document.documentElement.classList.toggle('tema-integra', activa);
    this.sincronizarChrome(this.oscuroActivo());
  }

  private aplicar(): void {
    const oscuro = this.tema() === 'oscuro'
      || (this.tema() === 'auto' && this.consultaOscuro.matches);
    document.documentElement.classList.toggle(CLASE_OSCURO, oscuro);
    this.oscuroActivo.set(oscuro);
    this.sincronizarChrome(oscuro);
  }

  private sincronizarChrome(oscuro: boolean): void {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--surface-canvas').trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: oscuro ? Style.Dark : Style.Light }).catch(() => undefined);
      if (color) StatusBar.setBackgroundColor({ color }).catch(() => undefined);
    }
  }

  private leerPreferencia(): Tema {
    try {
      const tema = this.storage.obtener<Tema>(TEMA_KEY);
      return tema === 'claro' || tema === 'oscuro' ? tema : 'auto';
    } catch {
      return 'auto';
    }
  }
}
