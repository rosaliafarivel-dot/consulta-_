import { Component, OnDestroy } from '@angular/core';
import { Subscription, of } from 'rxjs';
import { catchError, exhaustMap } from 'rxjs/operators';
import { FichajeService, LlamadoFichaje } from './fichaje.service';

@Component({
  standalone: false,
  templateUrl: './llamados.page.html',
  styleUrls: ['./fichaje.scss'],
})
export class LlamadosPage implements OnDestroy {
  sede = '';
  llamados: LlamadoFichaje[] = [];
  cargando = true;
  error = '';
  sonido = false;
  private lectura?: Subscription;
  private ultimoId?: number;
  private audioCtx?: AudioContext;
  private timerVoz?: ReturnType<typeof setTimeout>;
  private voces: SpeechSynthesisVoice[] = [];

  constructor(private fichaje: FichajeService) {}

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
    this.cargarVoces();
    this.lectura = this.fichaje.cambios('llamados').pipe(
      exhaustMap(() => this.fichaje.tablero().pipe(catchError(err => {
        this.error = err?.error?.error?.message ?? 'No se pudo actualizar la pantalla de llamados.';
        return of(null);
      })))
    ).subscribe(datos => {
      this.cargando = false;
      if (!datos) {
        this.llamados = [];
        return;
      }
      this.error = '';
      this.sede = datos.sede;
      this.llamados = datos.llamados;
      const actual = datos.llamados[0];
      if (actual && this.ultimoId !== undefined && actual.id > this.ultimoId && this.sonido) {
        this.anunciarLlamado(actual);
      }
      this.ultimoId = actual?.id ?? 0;
    });
  }

  ionViewDidLeave(): void {
    this.lectura?.unsubscribe();
    if (this.timerVoz) {
      clearTimeout(this.timerVoz);
      this.timerVoz = undefined;
    }
    if (this.sonido) window.speechSynthesis?.cancel();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = undefined;
  }

  desbloquearAudioSiBloqueado(): void {
    if (this.sonido) return;
    this.sonido = true;
    this.asegurarAudioContext();
    this.cargarVoces();
  }

  alternarSonido(event?: Event): void {
    event?.stopPropagation();
    this.sonido = !this.sonido;
    if (this.sonido) {
      this.asegurarAudioContext();
      this.cargarVoces();
      this.reproducirTimbre();
      this.programarVoz('Sonido y voz activados para llamados.');
    } else {
      if (this.timerVoz) clearTimeout(this.timerVoz);
      window.speechSynthesis?.cancel();
    }
  }

  probarSonido(event?: Event): void {
    event?.stopPropagation();
    this.sonido = true;
    this.asegurarAudioContext();
    this.cargarVoces();
    const actual = this.llamados[0];
    if (actual) {
      this.anunciarLlamado(actual);
    } else {
      this.reproducirTimbre();
      this.programarVoz('Prueba de sonido. Ficha 1. Por favor pasar a Consultorio.');
    }
  }

  formatearDestino(llamado: LlamadoFichaje): string {
    const nombresCampo = (llamado as unknown as { nombres?: string }).nombres?.trim();
    const partes = String(llamado.destino || '')
      .split('·')
      .map(p => p.trim())
      .filter(Boolean);

    if (!partes.length) return nombresCampo ?? '';

    const formateadas = partes.map(parte => {
      if (parte.includes(',')) {
        const soloNombre = parte.split(',').slice(1).join(',').trim();
        return nombresCampo || soloNombre || parte;
      }
      return parte;
    });

    if (nombresCampo && !partes.some(p => p.includes(',') || p.toLowerCase() === nombresCampo.toLowerCase())) {
      formateadas.push(nombresCampo);
    }
    return formateadas.join(' · ');
  }

  get sonidoDisponible(): boolean {
    return typeof window.SpeechSynthesisUtterance === 'function' && !!window.speechSynthesis;
  }

  get pantallaCompletaDisponible(): boolean {
    return document.fullscreenEnabled;
  }

  alternarPantallaCompleta(event?: Event): void {
    event?.stopPropagation();
    const peticion = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    void peticion.catch(() => undefined);
  }

  private anunciarLlamado(llamado: LlamadoFichaje): void {
    this.reproducirTimbre();
    this.programarVoz(this.construirFraseVoz(llamado));
  }

  private construirFraseVoz(llamado: LlamadoFichaje): string {
    const nombresCampo = (llamado as unknown as { nombres?: string }).nombres?.trim();
    const partes = String(llamado.destino || '')
      .split('·')
      .map(p => p.trim())
      .filter(Boolean);

    let paciente = nombresCampo || '';
    const destinoPartes: string[] = [];

    for (const p of partes) {
      if (p.includes(',')) {
        if (!paciente) paciente = p.split(',').slice(1).join(',').trim();
      } else if (/^dr\(a\)\.?|^dr\.|^dra\./i.test(p)) {
        // Evitar leer abreviaturas sueltas como "Dr(a)." en voz alta
        continue;
      } else {
        destinoPartes.push(p);
      }
    }

    const destinoLimpio = destinoPartes
      .join(' ')
      .replace(/\s+/g, ' ')
      .replace(/^Consultorio\s+/i, 'Consultorio de ')
      .trim() || 'Consultorio';

    const nombreVoz = paciente
      ? paciente.toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase())
      : '';

    return nombreVoz
      ? `Ficha ${llamado.reservaId}. ${nombreVoz}. Por favor pasar a ${destinoLimpio}.`
      : `Ficha ${llamado.reservaId}. Por favor pasar a ${destinoLimpio}.`;
  }

  private asegurarAudioContext(): AudioContext | undefined {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return undefined;
    if (!this.audioCtx) this.audioCtx = new Ctx();
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private reproducirTimbre(): void {
    const ctx = this.asegurarAudioContext();
    if (!ctx) return;
    const ahora = ctx.currentTime;
    const notas: Array<{ freq: number; inicio: number; dur: number }> = [
      { freq: 880, inicio: 0, dur: 0.30 },
      { freq: 659.25, inicio: 0.22, dur: 0.45 },
    ];
    for (const n of notas) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, ahora + n.inicio);
      gain.gain.setValueAtTime(0.0001, ahora + n.inicio);
      gain.gain.exponentialRampToValueAtTime(0.28, ahora + n.inicio + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + n.inicio + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ahora + n.inicio);
      osc.stop(ahora + n.inicio + n.dur + 0.02);
    }
  }

  private cargarVoces(): void {
    if (!window.speechSynthesis) return;
    const leer = () => {
      this.voces = window.speechSynthesis.getVoices();
    };
    leer();
    window.speechSynthesis.onvoiceschanged = leer;
  }

  private elegirVozEspanol(): SpeechSynthesisVoice | undefined {
    if (!this.voces.length && window.speechSynthesis) {
      this.voces = window.speechSynthesis.getVoices();
    }
    return (
      this.voces.find(v => v.lang.toLowerCase() === 'es-bo') ||
      this.voces.find(v => v.lang.toLowerCase() === 'es-419') ||
      this.voces.find(v => v.lang.toLowerCase().startsWith('es-'))
    );
  }

  private programarVoz(texto: string): void {
    if (!this.sonidoDisponible) return;
    if (this.timerVoz) clearTimeout(this.timerVoz);
    window.speechSynthesis.cancel();
    this.timerVoz = setTimeout(() => {
      const mensaje = new SpeechSynthesisUtterance(texto);
      mensaje.lang = 'es-BO';
      mensaje.rate = 0.96;
      const voz = this.elegirVozEspanol();
      if (voz) {
        mensaje.voice = voz;
        mensaje.lang = voz.lang;
      }
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(mensaje);
    }, 500);
  }
}
