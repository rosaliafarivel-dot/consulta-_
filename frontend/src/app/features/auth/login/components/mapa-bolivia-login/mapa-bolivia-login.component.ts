import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { Establecimiento } from '../../../../../core/models/medico.model';
import { StorageService } from '../../../../../core/services/storage.service';
import {
  calcularCamaraParaPuntos,
  calcularDuracionCamaraMs,
  calcularPosicionLuzPorcentaje,
  CAMARA_NACIONAL_INICIAL,
  EstadoCamaraMapa,
  formatearViewBoxCamara,
  limitarCamaraMapa,
  MAPA_BOLIVIA_VIEWBOX_ALTO,
  MAPA_BOLIVIA_VIEWBOX_ANCHO,
  PosicionLuzPorcentaje,
  PuntoSvg,
} from '../../bolivia-proyeccion.util';
import {
  agruparMarcadoresPorProximidad,
  calcularMarcadoresDesplegados,
  construirDepartamentosMapa,
  construirMarcadoresRegionales,
  DeptoMapaLogin,
  EntradaEtiquetaColision,
  GrupoCiudadMapa,
  MarcadorDesplegadoMapa,
  MarcadorRegionalMapa,
  normalizarClaveGeografica,
  resolverUbicacionEtiquetas,
  UbicacionEtiquetaResuelta,
} from '../../bolivia-regionales.config';

export type NivelNavegacionMapa = 'nacional' | 'ciudad' | 'sucursal';
export type VistaPanelLogin = 'mapa' | 'fotografia';

export const PREFERENCIA_VISTA_LOGIN_KEY = 'integra_login_vista_panel';
const DURACION_TRANSICION_VISTA_MS = 580;

export interface GrupoNacionalVista extends GrupoCiudadMapa {
  etiqueta: UbicacionEtiquetaResuelta;
  esActivo: boolean;
  esHover: boolean;
  nombreEtiqueta: string;
}

export interface MarcadorEnfocadoVista extends MarcadorDesplegadoMapa {
  etiquetaIzquierda: boolean;
  etiqueta: UbicacionEtiquetaResuelta;
  esActivo: boolean;
  esHover: boolean;
}

const ZOOM_MIN = 1;
const ZOOM_MAX = 24;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

@Component({
  standalone: false,
  selector: 'app-mapa-bolivia-login',
  templateUrl: './mapa-bolivia-login.component.html',
  styleUrls: ['./mapa-bolivia-login.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapaBoliviaLoginComponent implements OnChanges, OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);
  private readonly storage = inject(StorageService);

  @Input() establecimientos: Establecimiento[] = [];
  @Input() seleccionadoId: number | null = null;
  @Input() cargando = false;

  @Output() seleccionarEstablecimiento = new EventEmitter<number>();

  @ViewChild('panelRed') panelRedRef?: ElementRef<HTMLElement>;
  @ViewChild('lienzoMapa') lienzoMapaRef?: ElementRef<HTMLElement>;
  @ViewChild('svgMapa') svgMapaRef?: ElementRef<SVGSVGElement>;

  readonly zoomMin = ZOOM_MIN;
  readonly zoomMax = ZOOM_MAX;

  departamentos: DeptoMapaLogin[] = [];
  marcadores: MarcadorRegionalMapa[] = [];
  gruposNacionales: GrupoCiudadMapa[] = [];
  servidorPrincipal: Establecimiento | null = null;

  nivelVista: NivelNavegacionMapa = 'nacional';
  grupoEnfocado: GrupoCiudadMapa | null = null;
  deptoEnfocadoSlug: string | null = null;

  camara: EstadoCamaraMapa = { ...CAMARA_NACIONAL_INICIAL };

  hoverMarcador: MarcadorRegionalMapa | null = null;
  hoverGrupo: GrupoCiudadMapa | null = null;
  hoverDeptoSlug: string | null = null;
  ondaClicClave: string | null = null;

  vistaActiva: VistaPanelLogin = this.cargarVistaPreferida();
  transicionVista: 'ninguna' | 'hacia-foto' | 'hacia-mapa' = 'ninguna';
  readonly rutaFotografiaInstitucional = 'assets/login/fachada-caja-salud.webp';

  arrastrando = false;
  private rafCamaraId: number | null = null;
  private timerTransicionVista?: ReturnType<typeof setTimeout>;
  private timerOndaClic?: ReturnType<typeof setTimeout>;
  private punterosActivos = new Map<number, { x: number; y: number }>();
  private inicioArrastre?: { x: number; y: number; cx: number; cy: number; movido: boolean };
  private distanciaPinchInicial: { dist: number; zoom: number } | null = null;
  private suprimirClicTrasArrastre = false;

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['establecimientos']) {
      this.servidorPrincipal =
        this.establecimientos.find(e => e.stb_id === -1 && e.stb_estado === 'activo') ?? null;
      this.marcadores = construirMarcadoresRegionales(this.establecimientos);
      this.gruposNacionales = agruparMarcadoresPorProximidad(this.marcadores);
      this.departamentos = construirDepartamentosMapa(this.marcadores);
    }

    if (cambios['seleccionadoId'] || cambios['establecimientos']) {
      const animar = this.vistaActiva === 'mapa' && !cambios['establecimientos'];
      this.sincronizarVistaDesdeSeleccion(animar);
    }
  }

  ngOnDestroy(): void {
    this.cancelarAnimacionCamara();
    this.cancelarTransicionVista();
    this.cancelarOndaClic();
  }

  get enTransicionVista(): boolean {
    return this.transicionVista !== 'ninguna';
  }

  get etiquetaBotonIntercambio(): string {
    return this.vistaActiva === 'mapa' ? 'Ver fotografía institucional' : 'Ver mapa interactivo';
  }

  intercambiarVista(): void {
    this.seleccionarVista(this.vistaActiva === 'mapa' ? 'fotografia' : 'mapa');
  }

  seleccionarVista(destino: VistaPanelLogin): void {
    if (this.vistaActiva === destino) {
      return;
    }

    this.cancelarTransicionVista();
    this.cancelarAnimacionCamara();
    this.hoverMarcador = null;
    this.hoverGrupo = null;
    this.hoverDeptoSlug = null;

    this.vistaActiva = destino;
    this.guardarVistaPreferida(destino);

    const movimientoReducido =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (movimientoReducido) {
      this.transicionVista = 'ninguna';
      this.cdr.markForCheck();
      return;
    }

    this.transicionVista = destino === 'fotografia' ? 'hacia-foto' : 'hacia-mapa';
    this.cdr.markForCheck();

    this.timerTransicionVista = setTimeout(() => {
      this.transicionVista = 'ninguna';
      this.timerTransicionVista = undefined;
      this.cdr.markForCheck();
    }, DURACION_TRANSICION_VISTA_MS);
  }

  get marcadorSeleccionado(): MarcadorRegionalMapa | null {
    if (this.seleccionadoId === null) {
      return null;
    }
    return this.marcadores.find(m => m.id === this.seleccionadoId) ?? null;
  }

  get establecimientoSeleccionado(): Establecimiento | null {
    if (this.seleccionadoId === null) {
      return null;
    }
    return this.establecimientos.find(e => e.stb_id === this.seleccionadoId) ?? null;
  }

  get departamentoActivoSlug(): string | null {
    if (this.marcadorSeleccionado) {
      return this.marcadorSeleccionado.departamentoSlug;
    }
    if (this.grupoEnfocado) {
      return this.grupoEnfocado.departamentoSlug;
    }
    if (this.deptoEnfocadoSlug) {
      return this.deptoEnfocadoSlug;
    }
    const est = this.establecimientoSeleccionado;
    if (!est || est.stb_id === -1) {
      return null;
    }
    const clave = normalizarClaveGeografica(est.stb_departamento).replace(/\s+/g, '');
    return this.departamentos.some(d => d.slug === clave) ? clave : null;
  }

  get viewBoxActual(): string {
    return formatearViewBoxCamara(this.camara);
  }

  get zoomActual(): number {
    return this.camara.zoom;
  }

  /**
   * Compensación inversa de escala para que marcadores, áreas táctiles y etiquetas
   * conserven dimensiones cómodas en pantalla sin deformarse al hacer zoom.
   */
  get escalaMarcador(): number {
    return Number((1 / Math.pow(Math.max(1, this.camara.zoom), 0.92)).toFixed(4));
  }

  get puntoIluminacionActual(): PuntoSvg {
    if (this.hoverMarcador) {
      return { x: this.hoverMarcador.x, y: this.hoverMarcador.y };
    }
    if (this.marcadorSeleccionado) {
      return { x: this.marcadorSeleccionado.x, y: this.marcadorSeleccionado.y };
    }
    if (this.hoverGrupo) {
      return { x: this.hoverGrupo.x, y: this.hoverGrupo.y };
    }
    if (this.grupoEnfocado) {
      return { x: this.grupoEnfocado.x, y: this.grupoEnfocado.y };
    }
    if (this.hoverDeptoSlug) {
      const deptoHover = this.departamentos.find(d => d.slug === this.hoverDeptoSlug);
      if (deptoHover) {
        return { x: deptoHover.labelX, y: deptoHover.labelY };
      }
    }
    return { x: CAMARA_NACIONAL_INICIAL.cx, y: CAMARA_NACIONAL_INICIAL.cy };
  }

  get tieneIluminacionFocalizada(): boolean {
    return !!(
      this.marcadorSeleccionado ||
      this.grupoEnfocado ||
      this.hoverMarcador ||
      this.hoverGrupo ||
      this.hoverDeptoSlug
    );
  }

  get posicionLuzActual(): PosicionLuzPorcentaje {
    const rect = this.lienzoMapaRef?.nativeElement.getBoundingClientRect();
    return calcularPosicionLuzPorcentaje(
      this.puntoIluminacionActual,
      this.camara,
      rect?.width ?? 0,
      rect?.height ?? 0
    );
  }

  get vistaModificada(): boolean {
    return (
      this.nivelVista !== 'nacional' ||
      this.camara.zoom > 1.03 ||
      Math.abs(this.camara.cx - CAMARA_NACIONAL_INICIAL.cx) > 2 ||
      Math.abs(this.camara.cy - CAMARA_NACIONAL_INICIAL.cy) > 2
    );
  }

  get mostrarClustersNacionales(): boolean {
    return this.nivelVista === 'nacional' && this.camara.zoom < 2.2;
  }

  get puedeVolverACiudad(): boolean {
    if (this.nivelVista !== 'sucursal') {
      return false;
    }
    const grupo = this.grupoDeMarcadorSeleccionado;
    return !!grupo && grupo.cantidad > 1;
  }

  get grupoDeMarcadorSeleccionado(): GrupoCiudadMapa | null {
    const sel = this.marcadorSeleccionado;
    if (!sel) {
      return this.grupoEnfocado;
    }
    return this.gruposNacionales.find(g => g.marcadores.some(m => m.id === sel.id)) ?? null;
  }

  /**
   * Grupos nacionales con detección de colisiones de etiquetas y ordenación visual
   * para situar el elemento activo o bajo el cursor encima de marcadores vecinos.
   */
  get gruposNacionalesVista(): GrupoNacionalVista[] {
    if (!this.gruposNacionales.length) {
      return [];
    }

    const entradas: EntradaEtiquetaColision[] = this.gruposNacionales.map(g => {
      const esActivo = g.cantidad === 1 && this.seleccionadoId === g.marcadores[0].id;
      const esHover = this.hoverGrupo?.clave === g.clave;
      return {
        clave: g.clave,
        x: g.x,
        y: g.y,
        texto: g.titulo.split(' · ')[0],
        radioMarcador: g.cantidad > 1 ? 24 : 18.5,
        prioritario: esHover || esActivo,
        peso: g.cantidad * 10 + (g.disponibles > 0 ? 1 : 0),
      };
    });

    const ubicaciones = resolverUbicacionEtiquetas(entradas, this.escalaMarcador, 27);

    const lista = this.gruposNacionales.map(g => {
      const esActivo = g.cantidad === 1 && this.seleccionadoId === g.marcadores[0].id;
      const esHover = this.hoverGrupo?.clave === g.clave;
      return {
        ...g,
        etiqueta: ubicaciones.get(g.clave) ?? { dx: 0, dy: 42, textAnchor: 'middle', visible: true },
        esActivo,
        esHover,
        nombreEtiqueta: g.titulo.split(' · ')[0],
      };
    });

    return lista.sort((a, b) => {
      const pa = a.esHover ? 2 : a.esActivo ? 1 : 0;
      const pb = b.esHover ? 2 : b.esActivo ? 1 : 0;
      return pa - pb;
    });
  }

  /**
   * Marcadores visibles en Niveles 2 y 3 con separación mínima garantizada,
   * resolución de colisiones de etiquetas y ordenación superior para hover/selección.
   */
  get marcadoresDetalleVisibles(): MarcadorEnfocadoVista[] {
    if (this.mostrarClustersNacionales) {
      return [];
    }

    const focos = this.marcadoresEnFocoActual;
    const focoIds = new Set(focos.map(m => m.id));
    const desplegadosFoco = calcularMarcadoresDesplegados(focos, Math.max(this.camara.zoom, 6), 62);
    const centroX =
      desplegadosFoco.reduce((acc, item) => acc + item.x, 0) / Math.max(1, desplegadosFoco.length);

    const base: {
      marcador: MarcadorRegionalMapa;
      x: number;
      y: number;
      desplazado: boolean;
      enFoco: boolean;
    }[] = desplegadosFoco.map(item => ({ ...item, enFoco: true }));

    for (const m of this.marcadores) {
      if (!focoIds.has(m.id)) {
        base.push({ marcador: m, x: m.x, y: m.y, desplazado: false, enFoco: false });
      }
    }

    const entradasColision: EntradaEtiquetaColision[] = base
      .filter(item => item.enFoco)
      .map(item => {
        const esActivo = this.seleccionadoId === item.marcador.id;
        const esHover = this.hoverMarcador?.id === item.marcador.id;
        return {
          clave: `m:${item.marcador.id}`,
          x: item.x,
          y: item.y,
          texto: item.marcador.nombreCorto,
          radioMarcador: 19,
          prioritario: esHover || esActivo,
          peso: esActivo ? 100 : 10,
        };
      });

    const ubicaciones = resolverUbicacionEtiquetas(entradasColision, this.escalaMarcador, 26);

    const resultado: MarcadorEnfocadoVista[] = base.map(item => {
      const esActivo = this.seleccionadoId === item.marcador.id;
      const esHover = this.hoverMarcador?.id === item.marcador.id;
      const etiquetaIzquierda = item.x < centroX - 0.5;
      const etiqueta = ubicaciones.get(`m:${item.marcador.id}`) ?? {
        dx: etiquetaIzquierda ? -32 : 32,
        dy: 1,
        textAnchor: etiquetaIzquierda ? 'end' : 'start',
        visible: item.enFoco,
      };
      return {
        marcador: item.marcador,
        x: item.x,
        y: item.y,
        desplazado: item.desplazado,
        etiquetaIzquierda,
        etiqueta,
        esActivo,
        esHover,
      };
    });

    return resultado.sort((a, b) => {
      const pa = a.esHover ? 3 : a.esActivo ? 2 : this.esMarcadorEnFoco(a.marcador) ? 1 : 0;
      const pb = b.esHover ? 3 : b.esActivo ? 2 : this.esMarcadorEnFoco(b.marcador) ? 1 : 0;
      return pa - pb;
    });
  }

  get marcadoresEnFocoActual(): MarcadorRegionalMapa[] {
    if (this.grupoEnfocado) {
      return this.grupoEnfocado.marcadores;
    }
    if (this.deptoEnfocadoSlug) {
      return this.marcadores.filter(m => m.departamentoSlug === this.deptoEnfocadoSlug);
    }
    const grupoSel = this.grupoDeMarcadorSeleccionado;
    if (grupoSel) {
      return grupoSel.marcadores;
    }
    return this.marcadores;
  }

  esMarcadorEnFoco(marcador: MarcadorRegionalMapa): boolean {
    if (this.nivelVista === 'nacional') {
      return true;
    }
    if (this.marcadorSeleccionado?.id === marcador.id) {
      return true;
    }
    if (this.grupoEnfocado) {
      return this.grupoEnfocado.marcadores.some(m => m.id === marcador.id);
    }
    if (this.deptoEnfocadoSlug) {
      return marcador.departamentoSlug === this.deptoEnfocadoSlug;
    }
    return true;
  }

  elegirGrupoNacional(grupo: GrupoCiudadMapa): void {
    if (grupo.disponibles === 0) {
      return;
    }
    this.dispararOndaClic(grupo.clave);
    this.hoverGrupo = null;

    if (grupo.cantidad === 1) {
      const unico = grupo.marcadores[0];
      this.enfocarSucursal(unico, true);
      if (unico.disponible) {
        this.seleccionarEstablecimiento.emit(unico.id);
      }
      return;
    }

    this.enfocarCiudad(grupo, true);
  }

  elegirGrupoDesdeTeclado(evento: Event, grupo: GrupoCiudadMapa): void {
    evento.preventDefault();
    this.elegirGrupoNacional(grupo);
  }

  elegirMarcador(marcador: MarcadorRegionalMapa): void {
    if (!marcador.disponible) {
      return;
    }
    this.dispararOndaClic(`m:${marcador.id}`);
    this.hoverMarcador = null;
    this.enfocarSucursal(marcador, true);
    this.seleccionarEstablecimiento.emit(marcador.id);
  }

  elegirDesdeTeclado(evento: Event, marcador: MarcadorRegionalMapa): void {
    evento.preventDefault();
    this.elegirMarcador(marcador);
  }

  elegirDepartamento(depto: DeptoMapaLogin): void {
    if (this.suprimirClicTrasArrastre) {
      this.suprimirClicTrasArrastre = false;
      return;
    }
    if (!depto.habilitado) {
      return;
    }
    const gruposDepto = this.gruposNacionales.filter(
      g => g.departamentoSlug === depto.slug && g.disponibles > 0
    );
    if (!gruposDepto.length) {
      return;
    }

    if (gruposDepto.length === 1) {
      this.elegirGrupoNacional(gruposDepto[0]);
      return;
    }

    const marcadoresDepto = ([] as MarcadorRegionalMapa[]).concat(
      ...gruposDepto.map(g => g.marcadores)
    );
    this.nivelVista = 'ciudad';
    this.grupoEnfocado = null;
    this.deptoEnfocadoSlug = depto.slug;
    const destino = calcularCamaraParaPuntos(marcadoresDepto, 2.8, 7.5, 95);
    this.animarCamaraHacia(destino);
  }

  elegirServidorPrincipal(): void {
    if (!this.servidorPrincipal) {
      return;
    }
    this.seleccionarEstablecimiento.emit(this.servidorPrincipal.stb_id);
    this.restablecerVistaNacional();
  }

  volverAVistaCiudad(): void {
    const grupo = this.grupoDeMarcadorSeleccionado;
    if (!grupo) {
      this.restablecerVistaNacional();
      return;
    }
    this.enfocarCiudad(grupo, true);
  }

  restablecerVistaNacional(): void {
    this.nivelVista = 'nacional';
    this.grupoEnfocado = null;
    this.deptoEnfocadoSlug = null;
    this.hoverGrupo = null;
    this.hoverMarcador = null;
    this.animarCamaraHacia({ ...CAMARA_NACIONAL_INICIAL });
  }

  acercar(): void {
    this.cancelarAnimacionCamara();
    const factor = this.camara.zoom < 3 ? 1.55 : 1.45;
    const destino = limitarCamaraMapa(
      { ...this.camara, zoom: this.camara.zoom * factor },
      ZOOM_MIN,
      ZOOM_MAX
    );
    this.animarCamaraHacia(destino, 320);
    this.actualizarNivelPorZoom(destino.zoom);
  }

  alejar(): void {
    this.cancelarAnimacionCamara();
    const nuevoZoom = this.camara.zoom / 1.5;
    if (nuevoZoom <= 1.15) {
      this.restablecerVistaNacional();
      return;
    }
    const destino = limitarCamaraMapa({ ...this.camara, zoom: nuevoZoom }, ZOOM_MIN, ZOOM_MAX);
    this.animarCamaraHacia(destino, 320);
    this.actualizarNivelPorZoom(destino.zoom);
  }

  alHacerScrollZoom(evento: WheelEvent, contenedor: HTMLElement): void {
    evento.preventDefault();
    this.cancelarAnimacionCamara();

    const pasoFactor = Math.abs(evento.deltaY) < 40 ? 1.12 : 1.20;
    const factor = evento.deltaY < 0 ? pasoFactor : 1 / pasoFactor;
    const nuevoZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.camara.zoom * factor));
    if (Math.abs(nuevoZoom - this.camara.zoom) < 0.005) {
      return;
    }

    const puntoAntes = this.clienteAPuntoSvg(evento.clientX, evento.clientY, contenedor);
    const escalaZoom = this.camara.zoom / nuevoZoom;
    const nuevoCx = puntoAntes.x + (this.camara.cx - puntoAntes.x) * escalaZoom;
    const nuevoCy = puntoAntes.y + (this.camara.cy - puntoAntes.y) * escalaZoom;

    this.camara = limitarCamaraMapa({ cx: nuevoCx, cy: nuevoCy, zoom: nuevoZoom }, ZOOM_MIN, ZOOM_MAX);
    this.actualizarNivelPorZoom(this.camara.zoom);
    this.cdr.markForCheck();
  }

  alDobleClicMapa(evento: MouseEvent, contenedor: HTMLElement): void {
    const target = evento.target as HTMLElement | null;
    if (target?.closest('.marcador-regional') || target?.closest('.marcador-cluster')) {
      return;
    }
    const punto = this.clienteAPuntoSvg(evento.clientX, evento.clientY, contenedor);
    const zoomObjetivo = Math.min(ZOOM_MAX, Math.max(2.6, this.camara.zoom * 1.85));
    const destino = limitarCamaraMapa({ cx: punto.x, cy: punto.y, zoom: zoomObjetivo }, ZOOM_MIN, ZOOM_MAX);
    this.actualizarNivelPorZoom(destino.zoom);
    this.animarCamaraHacia(destino, 560);
  }

  alIniciarArrastre(evento: PointerEvent): void {
    const target = evento.target as HTMLElement | null;
    if (target?.closest('.marcador-regional') || target?.closest('.marcador-cluster')) {
      return;
    }

    this.punterosActivos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });

    if (this.punterosActivos.size === 2) {
      const pts = Array.from(this.punterosActivos.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      this.distanciaPinchInicial = { dist: Math.max(1, dist), zoom: this.camara.zoom };
      this.arrastrando = false;
      this.inicioArrastre = undefined;
      return;
    }

    if (this.camara.zoom <= 1.02) {
      return;
    }

    this.cancelarAnimacionCamara();
    this.arrastrando = true;
    this.inicioArrastre = {
      x: evento.clientX,
      y: evento.clientY,
      cx: this.camara.cx,
      cy: this.camara.cy,
      movido: false,
    };
  }

  alMoverArrastre(evento: PointerEvent, contenedor: HTMLElement): void {
    if (this.punterosActivos.has(evento.pointerId)) {
      this.punterosActivos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    }

    if (this.punterosActivos.size === 2 && this.distanciaPinchInicial) {
      const pts = Array.from(this.punterosActivos.values());
      const distActual = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const factor = distActual / this.distanciaPinchInicial.dist;
      const nuevoZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.distanciaPinchInicial.zoom * factor));
      this.camara = limitarCamaraMapa({ ...this.camara, zoom: nuevoZoom }, ZOOM_MIN, ZOOM_MAX);
      this.actualizarNivelPorZoom(this.camara.zoom);
      this.cdr.markForCheck();
      return;
    }

    if (!this.arrastrando || !this.inicioArrastre) {
      return;
    }

    const dxPx = evento.clientX - this.inicioArrastre.x;
    const dyPx = evento.clientY - this.inicioArrastre.y;
    if (!this.inicioArrastre.movido && Math.hypot(dxPx, dyPx) < 4) {
      return;
    }
    this.inicioArrastre.movido = true;

    const svgUnitsPerPx = this.obtenerUnidadesSvgPorPixel(contenedor);
    const nuevoCx = this.inicioArrastre.cx - dxPx * svgUnitsPerPx;
    const nuevoCy = this.inicioArrastre.cy - dyPx * svgUnitsPerPx;
    this.camara = limitarCamaraMapa({ ...this.camara, cx: nuevoCx, cy: nuevoCy }, ZOOM_MIN, ZOOM_MAX);
    this.aplicarCamaraEnDomDirecto();
  }

  alFinalizarArrastre(evento?: PointerEvent): void {
    if (evento) {
      this.punterosActivos.delete(evento.pointerId);
    } else {
      this.punterosActivos.clear();
    }
    if (this.punterosActivos.size < 2) {
      this.distanciaPinchInicial = null;
    }
    if (this.inicioArrastre?.movido) {
      this.suprimirClicTrasArrastre = true;
      setTimeout(() => {
        this.suprimirClicTrasArrastre = false;
      }, 60);
      this.cdr.markForCheck();
    }
    this.arrastrando = false;
    this.inicioArrastre = undefined;
  }

  trackByDepto(_: number, item: DeptoMapaLogin): string {
    return item.slug;
  }

  trackByGrupo(_: number, item: GrupoNacionalVista): string {
    return item.clave;
  }

  trackByMarcadorDetalle(_: number, item: MarcadorEnfocadoVista): number {
    return item.marcador.id;
  }

  private dispararOndaClic(clave: string): void {
    this.cancelarOndaClic();
    this.ondaClicClave = clave;
    this.timerOndaClic = setTimeout(() => {
      this.ondaClicClave = null;
      this.timerOndaClic = undefined;
      this.cdr.markForCheck();
    }, 420);
  }

  private sincronizarVistaDesdeSeleccion(animar: boolean): void {
    if (this.seleccionadoId === null || this.seleccionadoId === -1) {
      this.nivelVista = 'nacional';
      this.grupoEnfocado = null;
      this.deptoEnfocadoSlug = null;
      if (animar && this.vistaModificada) {
        this.animarCamaraHacia({ ...CAMARA_NACIONAL_INICIAL });
      } else {
        this.camara = { ...CAMARA_NACIONAL_INICIAL };
      }
      return;
    }

    const sel = this.marcadorSeleccionado;
    if (!sel) {
      return;
    }
    this.enfocarSucursal(sel, animar);
  }

  private enfocarCiudad(grupo: GrupoCiudadMapa, animar: boolean): void {
    this.nivelVista = 'ciudad';
    this.grupoEnfocado = grupo;
    this.deptoEnfocadoSlug = grupo.departamentoSlug;

    const zoomMaximoCiudad = grupo.cantidad > 1 ? 15 : 10;
    const zoomMinimoCiudad = grupo.cantidad > 1 ? 7.5 : 5.2;
    const destino = calcularCamaraParaPuntos(
      grupo.marcadores,
      zoomMinimoCiudad,
      zoomMaximoCiudad,
      grupo.cantidad > 1 ? 48 : 72
    );

    if (animar) {
      this.animarCamaraHacia(destino);
    } else {
      this.camara = destino;
    }
  }

  private enfocarSucursal(marcador: MarcadorRegionalMapa, animar: boolean): void {
    const grupo = this.gruposNacionales.find(g => g.marcadores.some(m => m.id === marcador.id)) ?? null;
    this.nivelVista = 'sucursal';
    this.grupoEnfocado = grupo;
    this.deptoEnfocadoSlug = marcador.departamentoSlug;

    const puntos = grupo && grupo.cantidad > 1 ? grupo.marcadores : [marcador];
    const camaraBase = calcularCamaraParaPuntos(
      puntos,
      grupo && grupo.cantidad > 1 ? 10.5 : 6.2,
      grupo && grupo.cantidad > 1 ? 17 : 10.5,
      grupo && grupo.cantidad > 1 ? 44 : 70
    );

    const cx = grupo && grupo.cantidad > 1 ? marcador.x * 0.45 + camaraBase.cx * 0.55 : marcador.x;
    const cy = grupo && grupo.cantidad > 1 ? marcador.y * 0.45 + camaraBase.cy * 0.55 : marcador.y;
    const destino = limitarCamaraMapa({ cx, cy, zoom: camaraBase.zoom }, ZOOM_MIN, ZOOM_MAX);

    if (animar) {
      this.animarCamaraHacia(destino);
    } else {
      this.camara = destino;
    }
  }

  private actualizarNivelPorZoom(zoom: number): void {
    if (zoom < 2.2) {
      this.nivelVista = 'nacional';
      this.grupoEnfocado = null;
      this.deptoEnfocadoSlug = null;
    } else if (this.nivelVista === 'nacional') {
      this.nivelVista = this.marcadorSeleccionado ? 'sucursal' : 'ciudad';
    }
  }

  private obtenerUnidadesSvgPorPixel(contenedor: HTMLElement): number {
    const rect = contenedor.getBoundingClientRect();
    const anchoVisible = MAPA_BOLIVIA_VIEWBOX_ANCHO / this.camara.zoom;
    const altoVisible = MAPA_BOLIVIA_VIEWBOX_ALTO / this.camara.zoom;
    if (!rect.width || !rect.height) {
      return 1;
    }
    const escalaContenido = Math.min(rect.width / anchoVisible, rect.height / altoVisible);
    return 1 / Math.max(0.001, escalaContenido);
  }

  private clienteAPuntoSvg(clientX: number, clientY: number, contenedor: HTMLElement): PuntoSvg {
    const rect = contenedor.getBoundingClientRect();
    const anchoVisible = MAPA_BOLIVIA_VIEWBOX_ANCHO / this.camara.zoom;
    const altoVisible = MAPA_BOLIVIA_VIEWBOX_ALTO / this.camara.zoom;
    if (!rect.width || !rect.height) {
      return { x: this.camara.cx, y: this.camara.cy };
    }
    const escalaContenido = Math.min(rect.width / anchoVisible, rect.height / altoVisible);
    const renderW = anchoVisible * escalaContenido;
    const renderH = altoVisible * escalaContenido;
    const offsetX = rect.left + (rect.width - renderW) / 2;
    const offsetY = rect.top + (rect.height - renderH) / 2;
    const vx = this.camara.cx - anchoVisible / 2;
    const vy = this.camara.cy - altoVisible / 2;

    return {
      x: vx + (clientX - offsetX) / escalaContenido,
      y: vy + (clientY - offsetY) / escalaContenido,
    };
  }

  private aplicarCamaraEnDomDirecto(): void {
    const svg = this.svgMapaRef?.nativeElement;
    if (svg) {
      svg.setAttribute('viewBox', this.viewBoxActual);
      const escalaTxt = `scale(${this.escalaMarcador})`;
      const nodos = svg.querySelectorAll('.marcador-escala');
      for (let i = 0; i < nodos.length; i += 1) {
        nodos[i].setAttribute('transform', escalaTxt);
      }
    }
    const panel = this.panelRedRef?.nativeElement;
    if (panel) {
      const luz = this.posicionLuzActual;
      panel.style.setProperty('--luz-x', `${luz.xPct}%`);
      panel.style.setProperty('--luz-y', `${luz.yPct}%`);
    }
  }

  private animarCamaraHacia(destino: EstadoCamaraMapa, duracionFijaMs?: number): void {
    this.cancelarAnimacionCamara();
    const destinoAcotado = limitarCamaraMapa(destino, ZOOM_MIN, ZOOM_MAX);
    const origen: EstadoCamaraMapa = { ...this.camara };
    const duracionMs = duracionFijaMs ?? calcularDuracionCamaraMs(origen, destinoAcotado);

    const movimientoReducido =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (movimientoReducido || typeof requestAnimationFrame !== 'function') {
      this.camara = destinoAcotado;
      this.cdr.markForCheck();
      return;
    }

    let inicio: number | null = null;
    let modoClusterPrevio = this.mostrarClustersNacionales;

    const paso = (ahora: number) => {
      if (inicio === null) {
        inicio = ahora;
      }
      const progreso = Math.max(0, Math.min(1, (ahora - inicio) / Math.max(1, duracionMs)));
      const t = easeInOutCubic(progreso);
      this.camara = {
        cx: origen.cx + (destinoAcotado.cx - origen.cx) * t,
        cy: origen.cy + (destinoAcotado.cy - origen.cy) * t,
        zoom: origen.zoom + (destinoAcotado.zoom - origen.zoom) * t,
      };
      this.aplicarCamaraEnDomDirecto();

      const cambioNivel = this.mostrarClustersNacionales !== modoClusterPrevio;
      if (cambioNivel) {
        modoClusterPrevio = this.mostrarClustersNacionales;
        this.ngZone.run(() => this.cdr.markForCheck());
      }

      if (progreso < 1) {
        this.rafCamaraId = requestAnimationFrame(paso);
      } else {
        this.ngZone.run(() => {
          this.camara = destinoAcotado;
          this.rafCamaraId = null;
          this.cdr.markForCheck();
        });
      }
    };

    // Ejecuta la interpolación de cámara fuera de NgZone para evitar detecciones innecesarias en cada fotograma
    this.ngZone.runOutsideAngular(() => {
      this.rafCamaraId = requestAnimationFrame(paso);
    });
  }

  private cancelarAnimacionCamara(): void {
    if (this.rafCamaraId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafCamaraId);
      this.rafCamaraId = null;
    }
  }

  private cancelarTransicionVista(): void {
    if (this.timerTransicionVista !== undefined) {
      clearTimeout(this.timerTransicionVista);
      this.timerTransicionVista = undefined;
    }
  }

  private cancelarOndaClic(): void {
    if (this.timerOndaClic !== undefined) {
      clearTimeout(this.timerOndaClic);
      this.timerOndaClic = undefined;
    }
  }

  private cargarVistaPreferida(): VistaPanelLogin {
    try {
      const guardada = this.storage.obtener<string>(PREFERENCIA_VISTA_LOGIN_KEY);
      return guardada === 'fotografia' ? 'fotografia' : 'mapa';
    } catch {
      return 'mapa';
    }
  }

  private guardarVistaPreferida(vista: VistaPanelLogin): void {
    try {
      this.storage.guardar(PREFERENCIA_VISTA_LOGIN_KEY, vista);
    } catch {
      // Ignora fallos de almacenamiento en navegadores restringidos
    }
  }
}
