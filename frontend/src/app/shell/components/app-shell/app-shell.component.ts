import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { BreakpointService } from '../../../core/services/breakpoint.service';
import { ModuloService } from '../../../core/services/modulo.service';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { Establecimiento } from '../../../core/models/medico.model';
import { Modulo } from '../../../core/models/modulo.model';
import { RUTA_VIGENCIA, moduloDeUrl } from '../../../core/utils/navegacion-modulos';
import { esSedeLaPaz } from '../../../core/utils/regional-lapaz';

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
  sedesOperacion: Establecimiento[] = [];
  sedesLaPaz: Establecimiento[] = [];
  sedesOtrasRegiones: Establecimiento[] = [];
  readonly opcionLaPaz = 'la-paz';
  errorSedes = false;
  private readonly modulos = signal<Modulo[]>([]);
  /** Módulo cuya ruta hace prefijo con la URL actual (o null en /landing). */
  readonly moduloActivo = signal<Modulo | null>(null);

  private readonly destruir$ = new Subject<void>();

  constructor(
    public bp: BreakpointService,
    private router: Router,
    private moduloService: ModuloService,
    private auth: AuthService,
    private establecimientos: EstablecimientoService
  ) {}

  ngOnInit(): void {
    if (this.vistaPrincipal) {
      this.establecimientos.listarEstablecimientos().pipe(takeUntil(this.destruir$)).subscribe({
        next: sedes => {
          this.sedesOperacion = sedes.filter(s => s.stb_id > 0 && s.stb_estado === 'activo');
          this.sedesLaPaz = this.sedesOperacion.filter(esSedeLaPaz);
          this.sedesOtrasRegiones = this.sedesOperacion.filter(sede => !esSedeLaPaz(sede));
        },
        error: () => this.errorSedes = true
      });
    }
    const rolId = this.auth.obtenerSesion()?.rol.rls_id;
    if (rolId != null) {
      this.moduloService.obtenerNavegacion(rolId)
        .pipe(takeUntil(this.destruir$))
        .subscribe(mods => {
          this.modulos.set(mods);
          this.recalcularModulo(this.router.url);
        });
    }

    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.destruir$))
      .subscribe(e => this.recalcularModulo((e as NavigationEnd).urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  /** true cuando hay un módulo activo con secciones y la pantalla es ancha. */
  get mostrarNavSeccion(): boolean {
    return this.bp.esAncho() && this.tieneSecciones;
  }

  /** Vigencia de Derechos trae sus propias pestañas: no lleva menú de secciones. */
  get tieneSecciones(): boolean {
    const activo = this.moduloActivo();
    return activo !== null && activo.mdl_ruta !== RUTA_VIGENCIA;
  }

  get vistaPrincipal(): boolean {
    return this.auth.obtenerSesion()?.alcanceDatos === 'global_local';
  }

  get sedeOperacionId(): number | undefined {
    return this.auth.obtenerEstablecimientoOperacion()?.stb_id;
  }

  get opcionServidor(): number | string {
    return this.esRegionalLaPaz ? this.opcionLaPaz : this.sedeOperacionId ?? 0;
  }

  seleccionarServidor(opcion: unknown): void {
    if (opcion !== this.opcionLaPaz) {
      this.seleccionarSedeOperacion(opcion);
      return;
    }
    if (this.esRegionalLaPaz) return;
    const sede = this.sedesLaPaz.find(s => /^Oficina Regional La Paz/i.test(s.stb_nombre)) ?? this.sedesLaPaz[0];
    if (sede) this.seleccionarSedeOperacion(sede.stb_id);
  }

  seleccionarSedeOperacion(id: unknown): void {
    const nuevoId = Number(id);
    if (nuevoId === (this.sedeOperacionId ?? 0)) return;
    const sede = this.sedesOperacion.find(s => s.stb_id === nuevoId);
    if (nuevoId !== 0 && !sede) return;
    this.auth.seleccionarEstablecimientoOperacion(sede);
    // Reiniciar también vistas de Ionic retenidas y cachés de servicios de todos
    // los módulos: no dejar datos de la sucursal anterior visibles en memoria.
    window.location.reload();
  }

  get moduloAfiliacion(): boolean {
    const ruta = this.moduloActivo()?.mdl_ruta;
    return ruta === '/afiliacion' || ruta === RUTA_VIGENCIA;
  }

  get moduloPorSede(): boolean {
    const ruta = this.moduloActivo()?.mdl_ruta;
    return ruta === '/vehiculos' || ruta === '/activos' || ruta === '/fichaje' || ruta === '/reserva-fichas' || ruta === '/consulta-externa';
  }

  get sedeVisible() {
    return this.auth.obtenerEstablecimientoOperacion();
  }

  nombreSedeOperativa(nombre: string): string {
    return nombre.replace(/\s*-\s*Caja de Salud de Caminos y R\.A\.\s*$/i, '').trim();
  }

  get esRegionalLaPaz(): boolean {
    return esSedeLaPaz(this.sedeVisible);
  }

  private recalcularModulo(url: string): void {
    const limpia = (url.split('?')[0] || '').replace(/\/+$/, '');
    const esAliasFichaje = limpia === '/consulta-externa/fichaje' || limpia.startsWith('/consulta-externa/fichaje/');
    const activo = (esAliasFichaje ? this.modulos().find(m => m.mdl_ruta === '/fichaje') : undefined)
      ?? moduloDeUrl(this.modulos(), limpia)
      ?? (this.coincide(limpia, '/fichaje') ? this.modulos().find(m => m.mdl_ruta === '/reserva-fichas')
        ?? this.modulos().find(m => m.mdl_ruta === '/consulta-externa') : null)
      ?? null;
    this.moduloActivo.set(activo);
  }

  private coincide(url: string, ruta: string): boolean {
    return url === ruta || url.startsWith(ruta + '/');
  }
}
