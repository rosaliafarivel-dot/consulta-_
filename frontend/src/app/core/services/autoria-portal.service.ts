import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, inject } from '@angular/core';
import { Subscription, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface ReferenciaAutoriaSistema {
  fragmentos: number[][];
  mascara: number[];
  sha256: string;
  firma?: string;
  estadoIntegridad?: string;
}

const SEGMENTOS_RESPALDO: ReadonlyArray<ReadonlyArray<number>> = [
  [94, 88, 51, 34, 52, 59, 35, 35, 62, 52, 60],
  [58, 120, 43, 49, 19, 94, 71],
  [99, 71, 92, 75, 120, 18, 97],
  [55, 21, 5, 19, 11, 229, 239, 206, 165, 172],
  [85, 121, 112, 115],
];
const MASCARA_RESPALDO: ReadonlyArray<number> = [0x3A, 0x55, 0x2F, 0x71, 0x19];
const SELLO_CANONICO_SHA256 = '85f2f5a999982a6fe448dd54d214160d77c453b5ee86089a30ae2438b1daffdc';

/**
 * Reconstruye dinámicamente desde fragmentos XOR y vigila en el DOM el registro
 * de autoría del Portal, anclándose como una marca diminuta y discreta en la
 * esquina inferior derecha del Login (y al pie en el tablero) sin tapar controles
 * ni bloquear el inicio de sesión.
 */
@Injectable({
  providedIn: 'root',
})
export class AutoriaPortalService {
  private readonly doc = inject(DOCUMENT);
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  private readonly apiBase = environment.apiUrl;

  private observadorRaiz?: MutationObserver;
  private observadorContenedor?: MutationObserver;
  private observadorNodo?: MutationObserver;
  private consultaRef?: Subscription;

  private raizPortal?: HTMLElement;
  private hostActual?: HTMLElement;
  private modoEsquinaLogin = false;
  private contenedorNodo?: HTMLElement;
  private textoNodo?: HTMLElement;

  private textoCanonico = this.reconstruirDesdeSegmentos(SEGMENTOS_RESPALDO, MASCARA_RESPALDO);
  private restaurando = false;
  private reparacionesVentana: number[] = [];
  private readonly alertasReportadas = new Set<string>();

  reconstruirDesdeSegmentos(
    segmentos: ReadonlyArray<ReadonlyArray<number>> = SEGMENTOS_RESPALDO,
    mascara: ReadonlyArray<number> = MASCARA_RESPALDO
  ): string {
    if (!segmentos.length || segmentos.length !== mascara.length) return '';
    return segmentos
      .map((bloque, i) =>
        bloque
          .map((byte, j) => String.fromCharCode(byte ^ ((mascara[i] + j * 3) & 0xff)))
          .join('')
      )
      .join('');
  }

  montarYVigilar(hostRaiz: HTMLElement): void {
    this.detenerVigilancia();
    this.raizPortal = hostRaiz;
    this.textoCanonico = this.reconstruirDesdeSegmentos(SEGMENTOS_RESPALDO, MASCARA_RESPALDO);

    this.vincularVistaActiva();
    this.iniciarObservadorRaiz();
    this.sincronizarReferenciaServidor();
  }

  sincronizarVista(): void {
    if (!this.raizPortal || this.restaurando) return;
    this.vincularVistaActiva();
  }

  detenerVigilancia(): void {
    this.consultaRef?.unsubscribe();
    this.consultaRef = undefined;
    this.observadorRaiz?.disconnect();
    this.observadorRaiz = undefined;
    this.observadorContenedor?.disconnect();
    this.observadorContenedor = undefined;
    this.observadorNodo?.disconnect();
    this.observadorNodo = undefined;
    this.contenedorNodo?.remove();
    this.contenedorNodo = undefined;
    this.textoNodo = undefined;
    this.hostActual = undefined;
    this.raizPortal = undefined;
    this.modoEsquinaLogin = false;
    this.reparacionesVentana = [];
  }

  async calcularSha256Hex(texto: string): Promise<string | null> {
    try {
      const cryptoObj = globalThis.crypto;
      if (!cryptoObj?.subtle) return null;
      const bytes = new TextEncoder().encode(texto);
      const digest = await cryptoObj.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return null;
    }
  }

  private resolverDestino(): { contenedor: HTMLElement | null; esLogin: boolean } {
    if (!this.raizPortal) return { contenedor: null, esLogin: false };
    const loginEl = this.raizPortal.querySelector<HTMLElement>('.login-wrapper.login-patronal, .login-wrapper');
    if (loginEl) {
      return { contenedor: loginEl, esLogin: true };
    }
    const mainEl = this.raizPortal.querySelector<HTMLElement>('.portal-main-content') || this.raizPortal;
    return { contenedor: mainEl, esLogin: false };
  }

  private vincularVistaActiva(): void {
    const { contenedor, esLogin } = this.resolverDestino();
    if (!contenedor) return;

    const cambioContenedor = this.hostActual !== contenedor || this.modoEsquinaLogin !== esLogin;
    this.hostActual = contenedor;
    this.modoEsquinaLogin = esLogin;
    this.asegurarNodoVisible();

    if (cambioContenedor || !this.observadorContenedor || !this.observadorNodo) {
      this.iniciarObservadoresContenedor();
    }
  }

  private sincronizarReferenciaServidor(): void {
    this.consultaRef?.unsubscribe();
    this.consultaRef = this.http
      .get<{ data: ReferenciaAutoriaSistema }>(`${this.apiBase}/portal-empleador/sistema/referencia`)
      .pipe(catchError(() => of(null)))
      .subscribe(async resp => {
        const ref = resp?.data;
        if (!ref?.fragmentos || !ref?.mascara) return;
        const remoto = this.reconstruirDesdeSegmentos(ref.fragmentos, ref.mascara);
        const hashRemoto = await this.calcularSha256Hex(remoto);
        const valido = Boolean(remoto)
          && ref.sha256 === SELLO_CANONICO_SHA256
          && (!hashRemoto || hashRemoto === SELLO_CANONICO_SHA256);

        if (!valido) {
          this.reportarAlerta('MISMATCH_HASH', 'La referencia recibida del servidor no coincide con el sello SHA-256.');
          return;
        }
        this.textoCanonico = remoto;
        this.asegurarNodoVisible();
      });
  }

  private asegurarNodoVisible(): void {
    if (!this.hostActual) return;
    this.restaurando = true;
    try {
      if (!this.contenedorNodo || !this.textoNodo) {
        this.crearElementosDom();
      }
      if (!this.hostActual.contains(this.contenedorNodo!)) {
        this.hostActual.appendChild(this.contenedorNodo!);
      }
      this.aplicarEstilosYContenido();
      this.observadorRaiz?.takeRecords();
      this.observadorContenedor?.takeRecords();
      this.observadorNodo?.takeRecords();
    } finally {
      this.restaurando = false;
    }
  }

  private crearElementosDom(): void {
    const marca = this.doc.createElement('div');
    marca.setAttribute('data-portal-meta', 'creditos-institucionales');
    marca.setAttribute('role', 'note');
    marca.setAttribute('aria-label', 'Registro de autoría del Portal del Empleador');

    const etiqueta = this.doc.createElement('span');
    marca.appendChild(etiqueta);

    this.contenedorNodo = marca;
    this.textoNodo = etiqueta;
  }

  private aplicarEstilosYContenido(): void {
    if (!this.contenedorNodo || !this.textoNodo) return;
    const el = this.contenedorNodo;
    el.hidden = false;
    el.removeAttribute('aria-hidden');

    // Reiniciar propiedades dependientes de layout al cambiar entre Login y Tablero
    el.style.cssText = '';
    el.style.setProperty('display', 'flex', 'important');
    el.style.setProperty('visibility', 'visible', 'important');
    el.style.setProperty('opacity', '0.72', 'important');
    el.style.setProperty('color', 'var(--text-tertiary)', 'important');
    el.style.setProperty('font-size', '9.5px', 'important');
    el.style.setProperty('line-height', '1.25', 'important');
    el.style.setProperty('letter-spacing', '0.02em', 'important');
    el.style.setProperty('pointer-events', 'none', 'important');
    el.style.setProperty('user-select', 'text', 'important');

    if (this.modoEsquinaLogin) {
      // Rincón inferior derecho del contenedor de Login sin obstruir tarjetas ni controles
      el.style.setProperty('position', 'absolute', 'important');
      el.style.setProperty('right', '16px', 'important');
      el.style.setProperty('bottom', '10px', 'important');
      el.style.setProperty('z-index', '3', 'important');
      el.style.setProperty('justify-content', 'flex-end', 'important');
      el.style.setProperty('text-align', 'right', 'important');
      el.style.setProperty('max-width', 'calc(100% - 32px)', 'important');
    } else {
      el.style.setProperty('position', 'relative', 'important');
      el.style.setProperty('width', '100%', 'important');
      el.style.setProperty('justify-content', 'flex-end', 'important');
      el.style.setProperty('padding', '8px 18px 12px', 'important');
      el.style.setProperty('z-index', '2', 'important');
    }

    this.textoNodo.hidden = false;
    this.textoNodo.removeAttribute('aria-hidden');
    this.textoNodo.style.setProperty('display', 'inline-block', 'important');
    this.textoNodo.style.setProperty('visibility', 'visible', 'important');
    this.textoNodo.style.setProperty('opacity', '1', 'important');
    if (this.textoNodo.textContent !== this.textoCanonico) {
      this.textoNodo.textContent = this.textoCanonico;
    }
  }

  private iniciarObservadorRaiz(): void {
    if (typeof MutationObserver === 'undefined' || !this.raizPortal) return;
    const zonaVistas = this.raizPortal.querySelector<HTMLElement>('.portal-main-content') || this.raizPortal;
    this.zone.runOutsideAngular(() => {
      this.observadorRaiz = new MutationObserver(() => {
        if (this.restaurando || !this.raizPortal) return;
        const { contenedor, esLogin } = this.resolverDestino();
        if (contenedor && (contenedor !== this.hostActual || esLogin !== this.modoEsquinaLogin)) {
          this.vincularVistaActiva();
        }
      });
      this.observadorRaiz.observe(zonaVistas, { childList: true });
    });
  }

  private iniciarObservadoresContenedor(): void {
    this.observadorContenedor?.disconnect();
    this.observadorNodo?.disconnect();
    if (typeof MutationObserver === 'undefined' || !this.hostActual || !this.contenedorNodo) return;

    this.zone.runOutsideAngular(() => {
      this.observadorContenedor = new MutationObserver(() => this.verificarIntegridadDom());
      this.observadorContenedor.observe(this.hostActual!, { childList: true });

      this.observadorNodo = new MutationObserver(() => this.verificarIntegridadDom());
      this.observadorNodo.observe(this.contenedorNodo!, {
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'],
        characterData: true,
        childList: true,
        subtree: true,
      });
    });
  }

  verificarIntegridadDom(): void {
    if (this.restaurando || !this.raizPortal || !this.hostActual || !this.contenedorNodo || !this.textoNodo) return;

    // Si Angular desmontó el contenedor anterior al cambiar de pantalla, reanclar sin falso positivo
    if (!this.raizPortal.contains(this.hostActual)) {
      this.vincularVistaActiva();
      return;
    }

    const ahora = Date.now();
    this.reparacionesVentana = this.reparacionesVentana.filter(t => ahora - t < 2000);
    if (this.reparacionesVentana.length >= 8) {
      return;
    }

    let motivo: string | null = null;
    if (!this.hostActual.contains(this.contenedorNodo)) {
      motivo = 'NODO_ELIMINADO';
    } else if (this.textoNodo.textContent !== this.textoCanonico) {
      motivo = 'TEXTO_ALTERADO';
    } else if (this.estaOculto(this.contenedorNodo) || this.estaOculto(this.textoNodo)) {
      motivo = 'OCULTAMIENTO_CSS';
    }

    if (!motivo) return;
    this.reparacionesVentana.push(ahora);
    this.asegurarNodoVisible();
    this.reportarAlerta(motivo, `Integridad DOM restaurada tras evento ${motivo}.`);
  }

  private estaOculto(el: HTMLElement): boolean {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return true;
    const inlineDisplay = el.style.display;
    const inlineVis = el.style.visibility;
    const inlineOpacity = Number.parseFloat(el.style.opacity || '1');
    if (inlineDisplay === 'none' || inlineVis === 'hidden' || inlineOpacity <= 0.35) return true;

    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number.parseFloat(cs.opacity || '1') <= 0.35) {
        return true;
      }
    }
    return false;
  }

  private reportarAlerta(motivo: string, detalle: string): void {
    if (this.alertasReportadas.has(motivo)) return;
    this.alertasReportadas.add(motivo);

    this.http
      .post(`${this.apiBase}/portal-empleador/sistema/referencia/alerta`, { motivo, detalle })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }
}
