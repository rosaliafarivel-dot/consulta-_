import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { BreakpointService } from '../../../core/services/breakpoint.service';
import { ModuloService } from '../../../core/services/modulo.service';
import { AuthService } from '../../../core/services/auth.service';
import { Modulo } from '../../../core/models/modulo.model';

/**
 * Orquestador de layout global. Compone la barra superior, el riel de módulos
 * (tablet/escritorio) o los tabs de módulo (teléfono), la banda de paciente,
 * migas, navegación de sección y el router-outlet. Decide riel / tabs según
 * BreakpointService y calcula el módulo activo emparejando `router.url` con
 * `mdl_ruta`.
 */
@Component({
  standalone: false,
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss']
})
export class AppShellComponent implements OnInit, OnDestroy {
  private readonly modulos = signal<Modulo[]>([]);
  /** Módulo cuya ruta hace prefijo con la URL actual (o null en /landing). */
  readonly moduloActivo = signal<Modulo | null>(null);

  private readonly destruir$ = new Subject<void>();

  constructor(
    public bp: BreakpointService,
    private router: Router,
    private moduloService: ModuloService,
    private auth: AuthService
  ) {}

  ngOnInit(): void {
    const rolId = this.auth.obtenerSesion()?.rol.rls_id;
    if (rolId != null) {
      this.moduloService.obtenerModulosPorRol(rolId)
        .pipe(takeUntil(this.destruir$))
        .subscribe((mods: Modulo[]) => {
          this.modulos.set(mods);
          this.recalcularModulo(this.router.url);
        });
    }

    this.router.events
      .pipe(
        filter((e: unknown): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntil(this.destruir$)
      )
      .subscribe((e: NavigationEnd) => this.recalcularModulo(e.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  /** true cuando hay un módulo activo con secciones y la pantalla es ancha. */
  get mostrarNavSeccion(): boolean {
    return this.bp.esAncho() && this.moduloActivo() !== null;
  }

  private recalcularModulo(url: string): void {
    const limpia = (url.split('?')[0] || '').replace(/\/+$/, '');
    const activo = this.modulos().find(m => this.coincide(limpia, m.mdl_ruta)) ?? null;
    this.moduloActivo.set(activo);
  }

  private coincide(url: string, ruta: string): boolean {
    return url === ruta || url.startsWith(ruta + '/');
  }
}
