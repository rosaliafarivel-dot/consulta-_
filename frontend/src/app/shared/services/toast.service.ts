import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';

/**
 * Servicio de notificaciones efímeras (toasts) construido sobre el
 * ToastController de Ionic. Cada método mapea un tono semántico a color,
 * icono y duración. El estado nunca se comunica solo por color: siempre se
 * muestra un icono junto al mensaje.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private toastController: ToastController) {}

  /** Notificación de éxito (verde, checkmark-circle). */
  exito(mensaje: string): Promise<void> {
    return this.mostrar(mensaje, 'success', 'checkmark-circle', 2600);
  }

  /** Notificación de error (rojo, alert-circle, duración extendida). */
  error(mensaje: string): Promise<void> {
    return this.mostrar(mensaje, 'danger', 'alert-circle', 3500);
  }

  /** Notificación de advertencia (ámbar, warning). */
  advertencia(mensaje: string): Promise<void> {
    return this.mostrar(mensaje, 'warning', 'warning', 2600);
  }

  /** Notificación informativa (neutro, information-circle). */
  info(mensaje: string): Promise<void> {
    return this.mostrar(mensaje, 'medium', 'information-circle', 2600);
  }

  private async mostrar(
    mensaje: string,
    color: string,
    icono: string,
    duracion: number
  ): Promise<void> {
    const toast = await this.toastController.create({
      message: mensaje,
      color,
      icon: icono,
      duration: duracion,
      position: 'top',
      buttons: [{ text: 'Cerrar', role: 'cancel' }]
    });
    await toast.present();
  }
}
