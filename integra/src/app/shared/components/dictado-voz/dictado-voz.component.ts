import { Component, EventEmitter, Input, Output } from '@angular/core';
import { VozService } from '../../../core/services/voz.service';

@Component({
  standalone: false,
  selector: 'app-dictado-voz',
  templateUrl: './dictado-voz.component.html',
  styleUrls: ['./dictado-voz.component.scss']
})
export class DictadoVozComponent {
  @Input() disabled = false;
  /** El host la pone en true mientras procesa la transcripción (ej. llamada a DeepSeek). */
  @Input() procesando = false;
  @Output() transcripcion = new EventEmitter<string>();
  @Output() errorVoz = new EventEmitter<string>();

  escuchando = false;

  constructor(private vozService: VozService) {}

  get modoVoz(): 'inactivo' | 'escuchando' | 'procesando' {
    if (this.escuchando) return 'escuchando';
    if (this.procesando) return 'procesando';
    return 'inactivo';
  }

  activarVoz(): void {
    if (this.escuchando) {
      this.vozService.detener();
      return;
    }
    if (this.procesando) return;

    if (!this.vozService.disponible) {
      this.errorVoz.emit('Micrófono no disponible en este navegador.');
      return;
    }

    this.escuchando = true;

    this.vozService.iniciarEscucha('es-ES').subscribe({
      next: transcript => {
        this.escuchando = false;
        this.transcripcion.emit(transcript);
      },
      error: err => {
        this.escuchando = false;
        const msg = typeof err === 'string' ? err : 'Error al capturar audio';
        this.errorVoz.emit(msg);
      }
    });
  }
}
