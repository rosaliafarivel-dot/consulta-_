import { Component } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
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

  constructor(private theme: ThemeService, router: Router) {
    this.theme.inicializar();
    router.events.pipe(
      filter(evento => evento instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.theme.aplicarPaletaIntegra(!router.routerState.snapshot.root.firstChild?.data['paletaPortal']);
    });
  }
}
