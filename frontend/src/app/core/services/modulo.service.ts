import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, combineLatest, of } from 'rxjs';
import { catchError, filter, finalize, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { PermisosService } from './permisos.service';
import { Modulo, ItemMenu } from '../models/modulo.model';
import { AccesosPropios } from '../models/usuario.model';
import { RUTA_VIGENCIA, ordenarNavegacion } from '../utils/navegacion-modulos';

interface AccesosDeUsuario extends AccesosPropios {
  usuarioId: number;
}

// Permite que la navegación nueva aparezca también en instalaciones cuyo
// catálogo PostgreSQL todavía conserve Interoperabilidad dentro de Configurar.
const MODULO_INTEROPERABILIDAD: Modulo = {
  mdl_id: 36,
  mdl_nombre: 'Interoperabilidad',
  mdl_descripcion: 'Administración de la API REST y conexión con sistemas externos autorizados',
  mdl_icono: 'git-network-outline',
  mdl_ruta: '/interoperabilidad',
  mdl_orden: 25,
  mdl_color: '#1976D2',
  mdl_grupo: 'Administración',
  mdl_roles: [1],
  mdl_activo: true
};

const MENUS_INTEROPERABILIDAD: ItemMenu[] = [
  { mns_id: 1702, mns_modulo_id: 36, mns_nombre: 'Tokens de API', mns_icono: 'key-outline', mns_ruta: '/interoperabilidad/tokens', mns_padre_id: null, mns_orden: 1, mns_activo: true },
  { mns_id: 3602, mns_modulo_id: 36, mns_nombre: 'Referencia de la API', mns_icono: 'code-slash-outline', mns_ruta: '/interoperabilidad/endpoints', mns_padre_id: null, mns_orden: 2, mns_activo: true },
  { mns_id: 3603, mns_modulo_id: 36, mns_nombre: 'Bitácora de acceso', mns_icono: 'document-text-outline', mns_ruta: '/interoperabilidad/accesos', mns_padre_id: null, mns_orden: 3, mns_activo: true },
  { mns_id: 3604, mns_modulo_id: 36, mns_nombre: 'HL7 / LIS', mns_icono: 'pulse-outline', mns_ruta: '/interoperabilidad/hl7', mns_padre_id: null, mns_orden: 4, mns_activo: true },
  { mns_id: 3605, mns_modulo_id: 36, mns_nombre: 'PACS / DICOM', mns_icono: 'images-outline', mns_ruta: '/interoperabilidad/pacs', mns_padre_id: null, mns_orden: 5, mns_activo: true }
];

@Injectable({ providedIn: 'root' })
export class ModuloService {
  /** Excepciones de módulo del usuario que inició sesión (sobre lo que le da su rol). */
  private readonly accesos = new BehaviorSubject<AccesosDeUsuario | null>(null);
  /** Usuario cuyas excepciones se están pidiendo ahora (evita pedidos repetidos, no cruzados). */
  private cargandoPara: number | null = null;

  constructor(
    private http: HttpClient,
    private permisosService: PermisosService,
    private auth: AuthService
  ) {}

  obtenerModulos(): Observable<Modulo[]> {
    return this.permisosService.obtenerModulos().pipe(
      map(modulos => {
        const activos = modulos.filter(m => m.mdl_activo &&
          m.mdl_ruta !== '/historia-clinica/solicitar-acceso' && m.mdl_nombre !== 'Solicitar Autorización'
        );
        const interopExistente = activos.find(m =>
          m.mdl_id === MODULO_INTEROPERABILIDAD.mdl_id || m.mdl_ruta === MODULO_INTEROPERABILIDAD.mdl_ruta
        );

        // La versión anterior guardaba este acceso dentro de Configurar. Se
        // normaliza la entrada aunque el backend ya tenga una fila parcial o
        // con permisos antiguos, mientras termina de actualizarse el catálogo.
        const resto = activos
          .filter(m => m !== interopExistente && m.mdl_id !== MODULO_INTEROPERABILIDAD.mdl_id && m.mdl_ruta !== MODULO_INTEROPERABILIDAD.mdl_ruta)
          .map(m => {
            const ordenEsperado: Record<number, number> = { 24: 26, 25: 27, 28: 28 };
            const orden = ordenEsperado[m.mdl_id];
            return orden && m.mdl_orden < orden ? { ...m, mdl_orden: orden } : m;
          });
        const interoperabilidad: Modulo = {
          ...MODULO_INTEROPERABILIDAD,
          ...interopExistente,
          mdl_id: MODULO_INTEROPERABILIDAD.mdl_id,
          mdl_nombre: MODULO_INTEROPERABILIDAD.mdl_nombre,
          mdl_ruta: MODULO_INTEROPERABILIDAD.mdl_ruta,
          mdl_orden: MODULO_INTEROPERABILIDAD.mdl_orden,
          mdl_icono: MODULO_INTEROPERABILIDAD.mdl_icono,
          mdl_grupo: MODULO_INTEROPERABILIDAD.mdl_grupo,
          mdl_roles: [...new Set([...(interopExistente?.mdl_roles ?? []), ...MODULO_INTEROPERABILIDAD.mdl_roles])],
          mdl_activo: true
        };
        return [...resto, interoperabilidad].sort((a, b) => a.mdl_orden - b.mdl_orden);
      })
    );
  }

  /**
   * Módulos del usuario en sesión: los de su rol, más los que un administrador le dio y menos los
   * que le quitó. Sin excepciones, es exactamente lo que da el rol.
   */
  obtenerModulosPorRol(rolId: number): Observable<Modulo[]> {
    const esEnfermeria = this.esRolEnfermeria();
    return combineLatest([this.obtenerModulos(), this.accesosDelUsuario()]).pipe(
      map(([modulos, acceso]) => {
        const permitidos = modulos.filter(m =>
          (m.mdl_id === MODULO_INTEROPERABILIDAD.mdl_id && rolId === 1) ||
          acceso.permitidos.includes(m.mdl_id) ||
          (m.mdl_roles.includes(rolId) && !acceso.denegados.includes(m.mdl_id))
        );
        // Aunque existan permisos heredados o excepciones individuales, estos
        // módulos de afiliación no corresponden al personal de Enfermería.
        return (esEnfermeria ? permitidos.filter(m => !this.esModuloAfiliacionNoAplicable(m)) : permitidos)
          .sort((a, b) => a.mdl_orden - b.mdl_orden);
      })
    );
  }

  // Agrupar solo la navegación. Los guardias y la matriz conservan ambos permisos.
  obtenerNavegacion(rolId: number): Observable<Modulo[]> {
    return this.obtenerModulosPorRol(rolId).pipe(map(modulos =>
      modulos.some(m => m.mdl_ruta === '/reserva-fichas' || m.mdl_ruta === '/consulta-externa')
        ? modulos.filter(m => m.mdl_ruta !== '/fichaje')
        : modulos
    ), switchMap(modulos => this.puedeVerVigencia(modulos).pipe(
      map(conVigencia => ordenarNavegacion(modulos, conVigencia))
    )));
  }

  /** El servidor filtra las secciones por rol: si no devuelve Vigencia, tampoco va en el menú principal. */
  private puedeVerVigencia(modulos: Modulo[]): Observable<boolean> {
    const afiliacion = modulos.find(m => m.mdl_ruta === '/afiliacion');
    if (!afiliacion) return of(false);
    return this.obtenerMenusDeModulo(afiliacion.mdl_id).pipe(
      map(menus => menus.some(m => m.mns_ruta === RUTA_VIGENCIA)),
      catchError(() => of(false))
    );
  }

  /** Vuelve a pedir las excepciones del usuario en sesión (tras editar sus propios permisos). */
  refrescarAccesos(): void {
    this.accesos.next(null);
    const id = this.auth.obtenerUsuarioActual()?.srs_id;
    if (id) this.cargarAccesos(id);
  }

  obtenerMenusDeModulo(moduloId: number): Observable<ItemMenu[]> {
    const catalogo = this.http.get<{ data: ItemMenu[] }>(`${environment.apiUrl}/modulos/${moduloId}/menus`).pipe(
      map(({ data }) => {
        let menus = data.filter(m => m.mns_activo && !(
          moduloId === 17 && (m.mns_ruta === '/configurar/interoperabilidad' || m.mns_nombre === 'Interoperabilidad')
        ));
        if (moduloId === 27 && this.esRolEnfermeria()) {
          menus = menus.map(m => m.mns_ruta === '/enfermeria/signos-vitales'
            ? { ...m, mns_nombre: 'Registrar Signos Vitales' }
            : m);
        }
        if (moduloId === MODULO_INTEROPERABILIDAD.mdl_id) {
          const completo = MENUS_INTEROPERABILIDAD.every(seccion => menus.some(m => m.mns_ruta === seccion.mns_ruta));
          if (!completo) return MENUS_INTEROPERABILIDAD;
        }
        return menus.sort((a, b) => a.mns_orden - b.mns_orden);
      })
    );
    if (moduloId !== 3 && moduloId !== 4) return catalogo;
    const accesos = this.http.get<{ data: ItemMenu[] }>(environment.apiUrl + '/fichaje/accesos').pipe(
      map(res => res.data), catchError(() => of([] as ItemMenu[]))
    );
    if (moduloId === 4) {
      const rol = this.auth.obtenerRolActual();
      const modulos = rol ? this.obtenerModulosPorRol(rol.rls_id) : of([] as Modulo[]);
      return combineLatest([catalogo, accesos, modulos]).pipe(map(([consulta, fichaje, propios]) => {
        const rutas = new Set(fichaje.map(m => m.mns_ruta));
        const secciones = consulta.map(item => {
          if (item.mns_ruta === '/consulta-externa/signos-vitales' && rutas.has('/fichaje/signos-vitales')) {
            return { ...item, mns_ruta: '/consulta-externa/fichaje/signos-vitales' };
          }
          if (item.mns_ruta === '/consulta-externa/consulta' && rutas.has('/fichaje/consultorios')) {
            return { ...item, mns_ruta: '/consulta-externa/fichaje/consultorios' };
          }
          return item;
        });
        // Enfermería puede operar la pantalla aunque no tenga acceso a la agenda.
        const llamados = fichaje.find(m => m.mns_ruta === '/fichaje/llamados');
        if (llamados && !propios.some(m => m.mdl_ruta === '/reserva-fichas')) secciones.push(llamados);
        return secciones;
      }));
    }
    return combineLatest([catalogo, accesos]).pipe(map(([reservas, fichaje]) => {
      if (!fichaje.length) return reservas;
      const buscar = (ruta: string) => fichaje.find(m => m.mns_ruta === '/fichaje/' + ruta);
      const agenda: ItemMenu[] = [], config: ItemMenu[] = [], reportes: ItemMenu[] = [];
      for (const item of reservas) {
        const nombre = item.mns_ruta.split('/').pop();
        if (nombre === 'agenda' || nombre === 'nueva' || nombre === 'calendario') {
          agenda.push(nombre === 'agenda' && buscar('turnos') ? { ...item, mns_nombre: 'Agenda y recepción' } : item);
        } else if (nombre === 'indicadores' || nombre === 'reporte') {
          reportes.push(item);
        } else {
          const ampliado = nombre === 'planificacion' ? buscar('horarios')
            : nombre === 'consultorios' ? buscar('gestion-consultorios') : undefined;
          config.push(ampliado ?? (nombre === 'consultorios' ? { ...item, mns_nombre: 'Gestión de consultorios' } : item));
        }
      }
      const profesionales = buscar('profesionales');
      if (profesionales) config.push(profesionales);
      const llamados = buscar('llamados');
      if (llamados) agenda.push(llamados);
      const agrupar = (items: ItemMenu[], grupo: string) => items.map(m => ({ ...m, mns_grupo: grupo }));
      return [...agrupar(agenda, 'Reservas'),
        ...agrupar(config, 'Configuración'), ...agrupar(reportes, 'Seguimiento')];
    }));
  }

  private esRolEnfermeria(): boolean {
    const codigo = this.auth.obtenerRolActual()?.rls_codigo?.trim().toLocaleLowerCase('es-BO');
    return codigo === 'enfermeria' || codigo === 'enfermeria_exclusiva';
  }

  private esModuloAfiliacionNoAplicable(modulo: Modulo): boolean {
    const ruta = modulo.mdl_ruta.replace(/\/+$/, '').toLocaleLowerCase('es-BO');
    const nombre = modulo.mdl_nombre.trim().toLocaleLowerCase('es-BO');
    return ['/subsidios', '/cotizaciones', '/mora'].includes(ruta)
      || ['subsidios', 'cotizaciones', 'cotizaciones y mora', 'mora'].includes(nombre);
  }

  private accesosDelUsuario(): Observable<AccesosPropios> {
    const usuarioId = this.auth.obtenerUsuarioActual()?.srs_id;
    if (!usuarioId) return of({ permitidos: [], denegados: [] });
    // Las excepciones son de una persona: al entrar otra en el mismo navegador se piden de nuevo.
    if (this.accesos.value?.usuarioId !== usuarioId) this.cargarAccesos(usuarioId);
    return this.accesos.pipe(
      filter((a): a is AccesosDeUsuario => a !== null && a.usuarioId === usuarioId)
    );
  }

  private cargarAccesos(usuarioId: number): void {
    if (this.cargandoPara === usuarioId) return;
    this.cargandoPara = usuarioId;
    this.http.get<{ data: AccesosPropios }>(`${environment.apiUrl}/usuarios/yo/accesos`).pipe(
      map(({ data }) => data),
      // Si falla, el menú sigue con lo del rol en vez de quedarse vacío.
      catchError(() => of<AccesosPropios>({ permitidos: [], denegados: [] })),
      finalize(() => { if (this.cargandoPara === usuarioId) this.cargandoPara = null; })
    ).subscribe(acceso => this.accesos.next({ usuarioId, ...acceso }));
  }
}
