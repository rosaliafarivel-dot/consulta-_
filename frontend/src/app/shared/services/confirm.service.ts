import { Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular';

export interface ConfirmarOpciones {
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  /** Si es true, el botón de confirmar se resalta como acción destructiva. */
  peligroso?: boolean;
}

/**
 * Servicio de confirmación modal construido sobre el AlertController de Ionic.
 * Devuelve una promesa que resuelve `true` sólo si el usuario confirma.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  constructor(private alertController: AlertController) {}

  async confirmar(opts: ConfirmarOpciones): Promise<boolean> {
    const {
      titulo,
      mensaje,
      textoConfirmar = 'Confirmar',
      textoCancelar = 'Cancelar',
      peligroso = false
    } = opts;

    const alert = await this.alertController.create({
      header: titulo,
      message: mensaje,
      backdropDismiss: true,
      buttons: [
        {
          text: textoCancelar,
          role: 'cancel'
        },
        {
          text: textoConfirmar,
          role: peligroso ? 'destructive' : 'confirm',
          cssClass: peligroso ? 'alert-boton-peligro' : undefined
        }
      ]
    });

    await alert.present();
    // El botón confirmar reporta su rol; cualquier otro rol (cancel, backdrop,
    // gesture) se interpreta como no confirmado.
    const { role } = await alert.onDidDismiss();
    return role === 'confirm' || role === 'destructive';
  }
}
