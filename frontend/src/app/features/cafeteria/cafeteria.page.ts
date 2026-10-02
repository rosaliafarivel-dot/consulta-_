import { Component } from '@angular/core';

/** Contenedor del módulo: barra fina con la campana de notificaciones sobre las pantallas. */
@Component({
  standalone: false,
  selector: 'app-cafeteria',
  template: `
    <div class="caf-barra"><app-notificaciones-caf></app-notificaciones-caf></div>
    <div class="caf-salida"><ion-router-outlet></ion-router-outlet></div>
  `,
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; }
    .caf-barra { position: relative; z-index: 10; display: flex; justify-content: flex-end; padding: 6px 16px 0; }
    /* ion-router-outlet es absoluto en Ionic: necesita un contenedor relativo que ocupe el resto */
    .caf-salida { position: relative; flex: 1; min-height: 0; }
  `]
})
export class CafeteriaPage {}
