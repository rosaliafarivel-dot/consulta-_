import { Injectable } from '@angular/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * Notificación local nativa (bandeja del sistema Android) vía
 * @capacitor/local-notifications. No hay backend (ni FCM/APNs), así que
 * esto es una notificación disparada localmente, no un push real — pide
 * permiso la primera vez y no hace nada si el usuario lo deniega.
 */
@Injectable({ providedIn: 'root' })
export class PushNotificationService {
  private siguienteId = 1;

  async mostrar(titulo: string, cuerpo: string): Promise<void> {
    try {
      let estado = await LocalNotifications.checkPermissions();
      if (estado.display !== 'granted') {
        estado = await LocalNotifications.requestPermissions();
      }
      if (estado.display !== 'granted') return;

      await LocalNotifications.schedule({
        notifications: [{ id: this.siguienteId++, title: titulo, body: cuerpo }]
      });
    } catch {
      // Silencioso: notificaciones no disponibles en esta plataforma/entorno.
    }
  }
}
