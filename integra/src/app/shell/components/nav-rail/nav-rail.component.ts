import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { ModuloService } from '../../../core/services/modulo.service';
import { AuthService } from '../../../core/services/auth.service';
import { StorageService } from '../../../core/services/storage.service';
import { Modulo } from '../../../core/models/modulo.model';
import { GrupoModulos, agruparModulos, estadoInicialAcordeon } from '../../../core/utils/agrupar-modulos';

const CLAVE_RAIL = 'integra_rail';

/**
 * Riel de módulos (barra lateral izquierda) para pantallas anchas. Carga los
 * módulos permitidos al rol de la sesión, resalta el activo por URL y admite
 * colapso persistente vía StorageService. Los módulos se agrupan por mdl_grupo
 * (EMR / Salud Pública / LIS / RIS-PACS / Banco de Sangre / Farmacia /
 * Administración) en un acordeón: solo "EMR" arranca expandido, el resto
 * colapsado.
 *
 * El agrupador junta módulos CONSECUTIVOS, así que el grupo depende de
 * mdl_orden: si los módulos de un grupo no quedan juntos, aparece dos veces.
 * Lo vigila backend/src/modules/modulos/modulos.navegacion.test.js.
 */
@Component({
  standalone: false,
  selector: 'app-nav-rail',
  templateUrl: './nav-rail.component.html',
  styleUrls: ['./nav-rail.component.scss']
})
export class NavRailComponent implements OnInit, OnDestroy {
  readonly modulos = signal<Modulo[]>([]);
  readonly grupos = signal<GrupoModulos[]>([]);
  readonly gruposExpandido = signal<Record<string, boolean>>({});
  readonly colapsado = signal<boolean>(false);
  readonly urlActual = signal<string>('');

  private readonly destruir$ = new Subject<void>();

  constructor(
    private moduloService: ModuloService,
    private auth: AuthService,
    private storage: StorageService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.colapsado.set(this.storage.obtener<boolean>(CLAVE_RAIL) ?? false);

    const rolId = this.auth.obtenerSesion()?.rol.rls_id;
    if (rolId != null) {
      this.moduloService.obtenerModulosPorRol(rolId)
        .pipe(takeUntil(this.destruir$))
        .subscribe((mods: Modulo[]) => {
          this.modulos.set(mods);
          const grupos = agruparModulos(mods);
          this.grupos.set(grupos);
          this.gruposExpandido.set(estadoInicialAcordeon(grupos));
        });
    }

    this.urlActual.set(this.router.url);
    this.router.events
      .pipe(
        filter((e: unknown): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntil(this.destruir$)
      )
      .subscribe((e: NavigationEnd) => this.urlActual.set(e.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  alternarColapso(): void {
    const nuevo = !this.colapsado();
    this.colapsado.set(nuevo);
    this.storage.guardar(CLAVE_RAIL, nuevo);
  }

  estaExpandido(nombreGrupo: string): boolean {
    return this.gruposExpandido()[nombreGrupo] ?? false;
  }

  alternarGrupo(nombreGrupo: string): void {
    this.gruposExpandido.update(estado => ({ ...estado, [nombreGrupo]: !estado[nombreGrupo] }));
  }

  esActivo(ruta: string): boolean {
    const url = (this.urlActual().split('?')[0] || '').replace(/\/+$/, '');
    return url === ruta || url.startsWith(ruta + '/');
  }

  ir(ruta: string): void {
    this.router.navigateByUrl(ruta);
  }
}
