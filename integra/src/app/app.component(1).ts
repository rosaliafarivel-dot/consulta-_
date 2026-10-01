import { Component } from '@angular/core';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent {
  // Marca visual de prueba para el Hot-Reload
  public hotReloadId: string = 'Actualizado: ' + new Date().toLocaleTimeString();

  constructor(private theme: ThemeService) {
    this.theme.inicializar();
  }
}
