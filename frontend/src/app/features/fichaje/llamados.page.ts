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

  constructor(private fichaje: FichajeService) {}

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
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
        this.anunciar(`Ficha ${actual.reservaId}. Diríjase a ${actual.destino}.`);
      }
      this.ultimoId = actual?.id ?? 0;
    });
  }

  ionViewDidLeave(): void {
    this.lectura?.unsubscribe();
    if (this.sonido) window.speechSynthesis?.cancel();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  alternarSonido(): void {
    this.sonido = !this.sonido;
    if (this.sonido) this.anunciar('Avisos de turnos activados.');
    else window.speechSynthesis?.cancel();
  }

  get sonidoDisponible(): boolean {
    return typeof window.SpeechSynthesisUtterance === 'function' && !!window.speechSynthesis;
  }

  get pantallaCompletaDisponible(): boolean {
    return document.fullscreenEnabled;
  }

  alternarPantallaCompleta(): void {
    const peticion = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    void peticion.catch(() => undefined);
  }

  private anunciar(texto: string): void {
    const mensaje = new SpeechSynthesisUtterance(texto);
    mensaje.lang = 'es-BO';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(mensaje);
  }
}
