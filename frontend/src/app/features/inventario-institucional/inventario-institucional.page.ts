import { Component } from '@angular/core';

/** Contenedor del módulo: las pantallas cuelgan de su propio router-outlet (como Cafetería). */
@Component({
  standalone: false,
  selector: 'app-inventario-institucional',
  template: `<div class="iin-salida"><ion-router-outlet></ion-router-outlet></div>`,
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; }
    /* ion-router-outlet es absoluto en Ionic: necesita un contenedor relativo que ocupe todo el alto */
    .iin-salida { position: relative; flex: 1; min-height: 0; }
  `]
})
export class InventarioInstitucionalPage {}
