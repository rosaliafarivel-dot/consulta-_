import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ContextoMdt, MedicinaTrabajoService, PermisoMdt } from './medicina-trabajo.service';

/** Permiso que pide cada pantalla. Gana la primera que coincide: las más específicas van antes. */
export const SECCIONES: { ruta: string; permiso: PermisoMdt }[] = [
  ...['preocupacional', 'postocupacional', 'control', 'incapacidades'].map(r => ({ ruta: `${r}/nuevo`, permiso: 'programar' as PermisoMdt })),
  { ruta: 'preocupacional', permiso: 'ver' }, { ruta: 'postocupacional', permiso: 'ver' }, { ruta: 'control', permiso: 'ver' }, { ruta: 'incapacidades', permiso: 'ver' },
  { ruta: 'inicio', permiso: 'ver' }, { ruta: 'seguimiento', permiso: 'ver' },
  { ruta: 'medicos', permiso: 'programar' }, { ruta: 'enfermeria', permiso: 'programar' }, { ruta: 'empresas', permiso: 'programar' }, { ruta: 'depurados', permiso: 'programar' },
  { ruta: 'bloqueos', permiso: 'programar' }, { ruta: 'registro-administrativo', permiso: 'programar' },
  { ruta: 'fichas', permiso: 'fichas' }, { ruta: 'signos', permiso: 'signos' }, { ruta: 'revision', permiso: 'revisar' }, { ruta: 'recepcion-', permiso: 'recepcion' },
  { ruta: 'informes-laboratorio', permiso: 'laboratorio' }, { ruta: 'informes-rayos-x', permiso: 'radiologia' },
  { ruta: 'certificado', permiso: 'clinico' }, { ruta: 'historial', permiso: 'clinico' }, { ruta: 'reportes', permiso: 'reportes' },
  { ruta: 'usuarios', permiso: 'admin' }, { ruta: 'configuracion', permiso: 'admin' }, { ruta: 'auditoria', permiso: 'admin' },
];

/** Marco común: carga el acceso según la función de la persona. */
@Component({
  standalone: false,
  selector: 'app-medicina-trabajo',
  templateUrl: './medicina-trabajo.page.html',
  styleUrls: ['./medicina-trabajo.page.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class MedicinaTrabajoPage implements OnInit {
  readonly contexto$ = this.api.contexto$;
  error = '';

  constructor(private api: MedicinaTrabajoService, private router: Router, private auth: AuthService) {}

  get sede(): string { return this.auth.obtenerSesion()?.establecimientoSeleccionado?.stb_nombre ?? 'otra sede'; }

  ngOnInit(): void { this.iniciar(); }

  /** Siempre pide el contexto de nuevo: pudo cambiar la persona o la sucursal. */
  async iniciar(): Promise<void> {
    this.error = '';
    this.api.contexto$.next(null);
    try { await this.api.refrescar(); } catch (err) { this.error = this.api.mensajeDe(err); }
  }

  /** La función de la persona no usa la sección abierta. */
  sinPermiso(c: ContextoMdt): boolean {
    const abierta = SECCIONES.find(s => this.router.url.startsWith(`/medicina-trabajo/${s.ruta}`));
    return Boolean(abierta && !c.permisos[abierta.permiso]);
  }
}
