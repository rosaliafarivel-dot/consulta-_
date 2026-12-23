import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { ModuloService } from '../../../core/services/modulo.service';
import { AuthService } from '../../../core/services/auth.service';
import { Modulo } from '../../../core/models/modulo.model';
import { moduloDeUrl } from '../../../core/utils/navegacion-modulos';

/**
 * Tira horizontal de módulos con scroll (teléfono): reemplaza al nav-rail
 * lateral, que no cabe en pantallas angostas. Carga los módulos permitidos
 * al rol de la sesión y resalta el activo por URL, igual que NavRailComponent
 * pero sin colapso ni pie "Inicio" (el logo del app-bar ya cumple ese rol).
 */
@Component({
  standalone: false,
  selector: 'app-module-tab-bar',
  templateUrl: './module-tab-bar.component.html',
  styleUrls: ['./module-tab-bar.component.scss']
})
export class ModuleTabBarComponent implements OnInit, OnDestroy {
  readonly modulos = signal<Modulo[]>([]);
  readonly urlActual = signal<string>('');

  private readonly destruir$ = new Subject<void>();

  constructor(
    private moduloService: ModuloService,
    private auth: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const rolId = this.auth.obtenerSesion()?.rol.rls_id;
    if (rolId != null) {
      this.moduloService.obtenerNavegacion(rolId)
        .pipe(takeUntil(this.destruir$))
        .subscribe(mods => this.modulos.set(mods));
    }

    this.urlActual.set(this.router.url);
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.destruir$))
      .subscribe(e => this.urlActual.set((e as NavigationEnd).urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  esActivo(ruta: string): boolean {
    const url = (this.urlActual().split('?')[0] || '').replace(/\/+$/, '');
    if (url.startsWith('/fichaje/') && !this.modulos().some(m => m.mdl_ruta === '/fichaje')) {
      return ruta === (this.modulos().some(m => m.mdl_ruta === '/reserva-fichas') ? '/reserva-fichas' : '/consulta-externa');
    }
    return moduloDeUrl(this.modulos(), url)?.mdl_ruta === ruta;
  }

  /** true si el módulo en `indice` inicia un grupo distinto al anterior (asume la lista ya ordenada por mdl_orden). */
  esNuevoGrupo(indice: number): boolean {
    if (indice === 0) return false;
    const actual = this.modulos()[indice];
    if (!actual?.mdl_grupo) return false;
    const anterior = this.modulos()[indice - 1];
    return actual.mdl_grupo !== anterior?.mdl_grupo;
  }

  ir(ruta: string): void {
    this.router.navigateByUrl(ruta);
  }
}
