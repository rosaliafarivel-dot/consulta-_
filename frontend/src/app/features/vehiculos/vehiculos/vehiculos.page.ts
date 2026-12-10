import { Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import * as L from 'leaflet';
import {
  ESTADOS_VEHICULO, EstadoVehiculo, TIPOS_VEHICULO, TipoVehiculo, Vehiculo, VehiculoDetalle
} from '../../../core/models/vehiculo.model';
import { Establecimiento } from '../../../core/models/medico.model';
import { AuthService } from '../../../core/services/auth.service';
import { centroDeSede } from '../../../core/utils/mapa-regional.util';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  veh_placa: '',
  veh_marca: '',
  veh_modelo: '',
  veh_anio: new Date().getFullYear(),
  veh_color: '',
  veh_tipo: 'automovil' as TipoVehiculo,
  veh_numero_motor: '',
  veh_numero_chasis: '',
  veh_capacidad_pasajeros: null as number | null,
  veh_kilometraje: 0,
  veh_estado: 'disponible' as EstadoVehiculo,
  veh_fecha_adquisicion: '',
  veh_establecimiento_id: null as number | null
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-flota',
  templateUrl: './vehiculos.page.html',
  styleUrls: ['../vehiculos.shared.scss', './vehiculos.page.scss']
})
export class VehiculosListaPage implements OnInit, OnDestroy {
  readonly tipos = TIPOS_VEHICULO;
  readonly estados = ESTADOS_VEHICULO;

  cargando = true;
  guardando = false;
  vista: 'listado' | 'detalle' | 'form' | 'mapa' = 'listado';

  vehiculos: Vehiculo[] = [];
  establecimientos: Establecimiento[] = [];
  busqueda = '';
  filtroEstado = '';
  filtroCategoria: 'todos' | 'flota' | 'ambulancias' = 'todos';
  gpsBusqueda = '';
  gpsEstado: 'todos' | 'live' | 'saved' | 'none' = 'todos';
  gpsTipo: 'todos' | 'flota' | 'ambulancias' = 'todos';
  gpsSeleccionadoId: number | null = null;

  private mapa: L.Map | null = null;
  private marcadores = new Map<number, { marcador: L.Marker; enVivo: boolean; ambulancia: boolean; seleccionado: boolean }>();
  private capaRuta: L.GeoJSON | null = null;
  vehiculoOrigenRuta: Vehiculo | null = null;
  private intervaloGps: ReturnType<typeof setInterval> | null = null;
  private readonly destruir$ = new Subject<void>();

  detalle: VehiculoDetalle | null = null;
  editandoId: number | null = null;
  form = { ...FORM_VACIO };

  constructor(
    private vehiculoService: VehiculoService,
    private establecimientoService: EstablecimientoService,
    private authService: AuthService,
    private toastService: ToastService,
    private ngZone: NgZone,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  /** Sólo admin y transporte pueden escribir (el backend lo vuelve a validar). */
  get puedeGestionar(): boolean {
    return ['admin', 'transporte'].includes(this.authService.obtenerRolActual()?.rls_codigo ?? '');
  }

  get esChofer(): boolean {
    return this.authService.obtenerRolActual()?.rls_codigo === 'chofer';
  }

  ngOnInit(): void {
    const categoriaInicial = this.route.snapshot.queryParamMap.get('vista');
    if (categoriaInicial === 'ambulancias' || this.route.snapshot.data['categoriaInicial'] === 'ambulancias') {
      this.filtroCategoria = 'ambulancias';
    }
    if (this.route.snapshot.data['vistaInicial'] === 'mapa') this.vista = 'mapa';
    this.route.queryParamMap.pipe(takeUntil(this.destruir$)).subscribe(params => {
      const siguiente = params.get('vista') === 'ambulancias' ? 'ambulancias' : 'todos';
      if (siguiente !== this.filtroCategoria) {
        this.filtroCategoria = siguiente;
        this.cargar();
      }
    });
    this.route.data.pipe(takeUntil(this.destruir$)).subscribe(data => {
      if (data['vistaInicial'] === 'mapa') {
        this.vista = 'mapa';
        this.iniciarActualizacionMapa();
        setTimeout(() => this.inicializarMapa(), 50);
      }
    });
    this.cargar();
    if (this.puedeGestionar) {
      this.establecimientoService.listarEstablecimientos().subscribe(l => this.establecimientos = l);
    }
  }

  ngOnDestroy(): void {
    if (this.intervaloGps) clearInterval(this.intervaloGps);
    this.mapa?.remove();
    this.destruir$.next();
    this.destruir$.complete();
  }

  cargar(): void {
    this.vehiculoService.listarVehiculos({
      q: this.vista === 'mapa' ? undefined : this.busqueda.trim() || undefined,
      estado: this.vista === 'mapa' ? undefined : this.filtroEstado || undefined,
      tipo: this.vista !== 'mapa' && this.filtroCategoria === 'ambulancias' ? 'ambulancia' : undefined
    }).subscribe({
      next: lista => {
        this.vehiculos = lista;
        this.cargando = false;
        if (this.vista === 'mapa') {
          if (this.mapa) this.actualizarMarcadoresMapa();
          else setTimeout(() => this.inicializarMapa(), 50);
        }
      },
      error: () => { this.cargando = false; this.toastService.error('No se pudo cargar la flota'); }
    });
  }

  get vehiculosFiltrados(): Vehiculo[] {
    if (this.filtroCategoria === 'ambulancias') return this.vehiculos.filter(v => v.veh_tipo === 'ambulancia');
    if (this.filtroCategoria === 'flota') return this.vehiculos.filter(v => v.veh_tipo !== 'ambulancia');
    return this.vehiculos;
  }

  get vehiculosSinGps(): Vehiculo[] {
    return this.vehiculosFiltrados.filter(v => v.veh_ubicacion_lat == null || v.veh_ubicacion_lng == null);
  }

  get vehiculosGpsBase(): Vehiculo[] {
    const q = this.gpsBusqueda.trim().toLocaleLowerCase();
    return this.vehiculos.filter(v => {
      const tipoOk = this.gpsTipo === 'todos' || (this.gpsTipo === 'ambulancias') === (v.veh_tipo === 'ambulancia');
      const textoOk = !q || `${v.veh_placa} ${v.veh_marca} ${v.veh_modelo}`.toLocaleLowerCase().includes(q);
      return tipoOk && textoOk;
    });
  }

  get vehiculosMapaFiltrados(): Vehiculo[] {
    const prioridad = { live: 0, saved: 1, none: 2 };
    return this.vehiculosGpsBase
      .filter(v => this.gpsEstado === 'todos' || this.estadoGps(v) === this.gpsEstado)
      .sort((a, b) => prioridad[this.estadoGps(a)] - prioridad[this.estadoGps(b)]
        || this.edadUbicacion(a) - this.edadUbicacion(b));
  }

  get vehiculoGpsSeleccionado(): Vehiculo | null {
    return this.vehiculos.find(v => v.veh_id === this.gpsSeleccionadoId) ?? null;
  }

  get gpsEnVivoCount(): number { return this.vehiculosGpsBase.filter(v => this.estadoGps(v) === 'live').length; }
  get gpsGuardadasCount(): number { return this.vehiculosGpsBase.filter(v => this.estadoGps(v) === 'saved').length; }
  get gpsSinReporteCount(): number { return this.vehiculosGpsBase.filter(v => this.estadoGps(v) === 'none').length; }

  estadoGps(v: Vehiculo): 'live' | 'saved' | 'none' {
    if (v.veh_ubicacion_lat == null || v.veh_ubicacion_lng == null) return 'none';
    return this.ubicacionEsReciente(v) ? 'live' : 'saved';
  }

  estadoGpsClase(v: Vehiculo): string { return `estado-${this.estadoGps(v)}`; }

  private edadUbicacion(v: Vehiculo): number {
    return v.veh_ubicacion_actualizada_en ? Date.now() - new Date(v.veh_ubicacion_actualizada_en).getTime() : Number.MAX_SAFE_INTEGER;
  }

  etiquetaTipoGps(v: Vehiculo): string {
    return v.veh_tipo === 'ambulancia' ? 'Ambulancia' : this.etiquetaTipo(v.veh_tipo);
  }

  etiquetaTiempoGps(v: Vehiculo): string {
    if (this.estadoGps(v) === 'live') return 'En vivo';
    if (this.estadoGps(v) === 'none') return 'Sin reporte';
    if (!v.veh_ubicacion_actualizada_en) return 'Ubicación guardada';
    const minutos = Math.max(1, Math.round(this.edadUbicacion(v) / 60000));
    return minutos < 60 ? `hace ${minutos} min` : minutos < 1440 ? `hace ${Math.round(minutos / 60)} h` : `hace ${Math.round(minutos / 1440)} d`;
  }

  seleccionarVehiculoGps(id: number, volar = true): void {
    const vehiculo = this.vehiculos.find(v => v.veh_id === id);
    if (!vehiculo) return;
    this.gpsSeleccionadoId = id;
    if (volar && this.mapa && vehiculo.veh_ubicacion_lat != null && vehiculo.veh_ubicacion_lng != null) {
      this.mapa.flyTo([vehiculo.veh_ubicacion_lat, vehiculo.veh_ubicacion_lng], Math.max(this.mapa.getZoom(), 14), { duration: 0.5 });
    }
    this.actualizarMarcadoresMapa();
  }

  cerrarFichaGps(): void {
    this.gpsSeleccionadoId = null;
    this.actualizarMarcadoresMapa();
  }

  iniciarRutaGps(v: Vehiculo): void {
    if (v.veh_ubicacion_lat == null || v.veh_ubicacion_lng == null) return;
    this.gpsSeleccionadoId = v.veh_id;
    this.vehiculoOrigenRuta = v;
    if (this.mapa) this.mapa.getContainer().style.cursor = 'crosshair';
    this.toastService.exito('Haz clic en el mapa para elegir el destino de la ruta.');
  }

  cancelarRutaGps(): void {
    this.vehiculoOrigenRuta = null;
    if (this.mapa) this.mapa.getContainer().style.cursor = '';
    this.capaRuta?.remove();
    this.capaRuta = null;
  }

  get vehiculosEnVivo(): number {
    return this.vehiculosFiltrados.filter(v => this.ubicacionEsReciente(v)).length;
  }

  get ubicacionesGuardadas(): number {
    return this.vehiculosFiltrados.filter(v => v.veh_ubicacion_lat != null && v.veh_ubicacion_lng != null && !this.ubicacionEsReciente(v)).length;
  }

  cambiarCategoria(valor: unknown): void {
    const seleccion = (valor as CustomEvent<{ value?: string }>).detail?.value;
    this.filtroCategoria = seleccion === 'flota' || seleccion === 'ambulancias' ? seleccion : 'todos';
    this.cargar();
  }

  verMapa(): void {
    this.vista = 'mapa';
    this.gpsBusqueda = '';
    this.gpsEstado = 'todos';
    this.gpsTipo = 'todos';
    this.gpsSeleccionadoId = null;
    this.vehiculoOrigenRuta = null;
    this.iniciarActualizacionMapa();
    this.cargar();
  }

  private inicializarMapa(): void {
    this.mapa?.remove();
    this.mapa = null;
    this.marcadores.clear();
    const contenedor = document.getElementById('mapa-flota-unificada');
    if (!contenedor) return;
    const conUbicacion = this.vehiculosMapaFiltrados.filter(v => v.veh_ubicacion_lat != null && v.veh_ubicacion_lng != null);
    const centroRegional = centroDeSede(this.authService.obtenerEstablecimientoOperacion());
    const primero = conUbicacion[0];
    const centro: [number, number] = centroRegional ?? (primero
      ? [primero.veh_ubicacion_lat!, primero.veh_ubicacion_lng!]
      : [-17, -65]);
    this.mapa = L.map(contenedor).setView(centro, centroRegional || primero ? 12 : 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors', maxZoom: 19
    }).addTo(this.mapa);
    this.mapa.on('click', evento => {
      if (this.vehiculoOrigenRuta) void this.ngZone.run(() => this.trazarRuta(this.vehiculoOrigenRuta as Vehiculo, evento.latlng));
    });
    this.actualizarMarcadoresMapa();
    if (!centroRegional && conUbicacion.length > 1) {
      this.mapa.fitBounds(conUbicacion.map(v => [v.veh_ubicacion_lat!, v.veh_ubicacion_lng!]) as [number, number][], { padding: [30, 30] });
    }
  }

  actualizarMarcadoresMapa(): void {
    if (!this.mapa) return;
    const ubicados = this.vehiculosMapaFiltrados.filter(v => v.veh_ubicacion_lat != null && v.veh_ubicacion_lng != null);
    const ids = new Set(ubicados.map(v => v.veh_id));
    this.marcadores.forEach(({ marcador }, id) => {
      if (!ids.has(id)) { marcador.remove(); this.marcadores.delete(id); }
    });
    ubicados.forEach(v => {
      const ambulancia = v.veh_tipo === 'ambulancia';
      const enVivo = this.ubicacionEsReciente(v);
      const seleccionado = this.gpsSeleccionadoId === v.veh_id;
      let estadoMarcador = this.marcadores.get(v.veh_id);
      if (!estadoMarcador) {
        const marcador = L.marker([v.veh_ubicacion_lat!, v.veh_ubicacion_lng!], { icon: this.iconoGps(enVivo, ambulancia, seleccionado) }).addTo(this.mapa as L.Map);
        marcador.on('click', evento => {
          L.DomEvent.stopPropagation(evento.originalEvent);
          this.ngZone.run(() => this.seleccionarVehiculoGps(v.veh_id, false));
        });
        estadoMarcador = { marcador, enVivo, ambulancia, seleccionado };
        this.marcadores.set(v.veh_id, estadoMarcador);
      }
      estadoMarcador.marcador.setLatLng([v.veh_ubicacion_lat!, v.veh_ubicacion_lng!]);
      if (estadoMarcador.enVivo !== enVivo || estadoMarcador.ambulancia !== ambulancia || estadoMarcador.seleccionado !== seleccionado) {
        estadoMarcador.marcador.setIcon(this.iconoGps(enVivo, ambulancia, seleccionado));
        estadoMarcador.enVivo = enVivo;
        estadoMarcador.ambulancia = ambulancia;
        estadoMarcador.seleccionado = seleccionado;
      }
      estadoMarcador.marcador.bindPopup(`<strong>${v.veh_placa}</strong><br>${v.veh_marca} ${v.veh_modelo}<br>${ambulancia ? 'Ambulancia' : this.etiquetaTipo(v.veh_tipo)} · ${this.etiquetaEstado(v.veh_estado)}<br><strong>${enVivo ? '● GPS en vivo' : '○ Ubicación guardada'}</strong><br>${this.etiquetaActualizacion(v)}`);
    });
  }

  private iconoGps(enVivo: boolean, ambulancia: boolean, seleccionado = false): L.DivIcon {
    const clase = enVivo ? 'gps-en-vivo' : 'gps-guardado';
    const tipo = ambulancia ? 'gps-ambulancia' : 'gps-flota';
    const ondas = enVivo ? '<i class="gps-onda"></i><i class="gps-onda gps-onda-segunda"></i>' : '';
    return L.divIcon({
      className: 'gps-icono-contenedor',
      html: `<span class="gps-icono ${clase} ${tipo} ${seleccionado ? 'gps-seleccionado' : ''}">${ondas}<b></b></span>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });
  }

  private iniciarActualizacionMapa(): void {
    if (this.intervaloGps) clearInterval(this.intervaloGps);
    this.intervaloGps = setInterval(() => this.cargar(), 5000);
  }

  ubicacionEsReciente(v: Vehiculo): boolean {
    if (!v.veh_ubicacion_actualizada_en) return false;
    const edad = Date.now() - new Date(v.veh_ubicacion_actualizada_en).getTime();
    return edad >= 0 && edad <= 30000;
  }

  etiquetaActualizacion(v: Vehiculo): string {
    if (!v.veh_ubicacion_actualizada_en) return 'Sin hora de reporte';
    return `Actualizado ${new Date(v.veh_ubicacion_actualizada_en).toLocaleTimeString()}`;
  }

  private async trazarRuta(vehiculo: Vehiculo, destino: L.LatLng): Promise<void> {
    if (vehiculo.veh_ubicacion_lat == null || vehiculo.veh_ubicacion_lng == null || !this.mapa) return;
    const origen = `${vehiculo.veh_ubicacion_lng},${vehiculo.veh_ubicacion_lat}`;
    const fin = `${destino.lng},${destino.lat}`;
    try {
      const respuesta = await fetch(`https://router.project-osrm.org/route/v1/driving/${origen};${fin}?overview=full&geometries=geojson`);
      if (!respuesta.ok) throw new Error('No se pudo consultar la ruta');
      const resultado = await respuesta.json();
      const geometria = resultado.routes?.[0]?.geometry;
      if (!geometria) throw new Error('No se encontró una ruta por calles entre esos puntos');
      this.capaRuta?.remove();
      this.capaRuta = L.geoJSON(geometria, { style: { color: '#2563EB', weight: 5, opacity: 0.85 } }).addTo(this.mapa);
      this.mapa.fitBounds(this.capaRuta.getBounds(), { padding: [32, 32] });
      this.vehiculoOrigenRuta = null;
      this.mapa.getContainer().style.cursor = '';
    } catch (error) {
      this.toastService.error(error instanceof Error ? error.message : 'No se pudo dibujar la ruta');
    }
  }

  registrarUbicacion(v: Vehiculo, evento?: Event): void {
    evento?.stopPropagation();
    if (!navigator.geolocation) {
      this.toastService.advertencia('Este navegador no permite obtener la ubicación GPS');
      return;
    }
    navigator.geolocation.getCurrentPosition(posicion => {
      this.vehiculoService.actualizarUbicacionVehiculo(v.veh_id, posicion.coords.latitude, posicion.coords.longitude).subscribe({
        next: () => { this.toastService.exito(`Ubicación GPS guardada para ${v.veh_placa}`); this.cargar(); },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la ubicación GPS')
      });
    }, error => {
      const mensaje = error.code === error.PERMISSION_DENIED
        ? 'Permite el acceso a la ubicación en el navegador para reportar el GPS.'
        : 'No se pudo obtener la ubicación de este dispositivo.';
      this.toastService.error(mensaje);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  verRegistro(v: Vehiculo): void {
    this.verDetalle(v);
  }

  etiquetaTipo(t: string): string { return this.tipos.find(x => x.valor === t)?.etiqueta ?? t; }
  etiquetaEstado(e: string): string { return this.estados.find(x => x.valor === e)?.etiqueta ?? e; }
  tonoEstado(e: string): string { return this.estados.find(x => x.valor === e)?.tono ?? 'neutral'; }
  nombreEstablecimiento(id: number | null): string {
    return this.establecimientos.find(e => e.stb_id === id)?.stb_nombre ?? '—';
  }

  abrirNuevo(): void {
    this.editandoId = null;
    this.form = {
      ...FORM_VACIO,
      veh_tipo: this.filtroCategoria === 'ambulancias' ? 'ambulancia' : FORM_VACIO.veh_tipo,
      veh_establecimiento_id: this.establecimientos[0]?.stb_id ?? null
    };
    this.vista = 'form';
  }

  abrirEdicion(): void {
    const v = this.detalle;
    if (!v) { return; }
    this.editandoId = v.veh_id;
    this.form = {
      veh_placa: v.veh_placa, veh_marca: v.veh_marca, veh_modelo: v.veh_modelo, veh_anio: v.veh_anio,
      veh_color: v.veh_color ?? '', veh_tipo: v.veh_tipo, veh_numero_motor: v.veh_numero_motor ?? '',
      veh_numero_chasis: v.veh_numero_chasis ?? '', veh_capacidad_pasajeros: v.veh_capacidad_pasajeros,
      veh_kilometraje: v.veh_kilometraje, veh_estado: v.veh_estado,
      veh_fecha_adquisicion: v.veh_fecha_adquisicion ?? '', veh_establecimiento_id: v.veh_establecimiento_id
    };
    this.vista = 'form';
  }

  verDetalle(v: Vehiculo): void {
    this.vehiculoService.obtenerVehiculo(v.veh_id).subscribe({
      next: d => { this.detalle = d; this.vista = 'detalle'; },
      error: () => this.toastService.error('No se pudo cargar el vehículo')
    });
  }

  volver(): void {
    if (this.vista === 'mapa') {
      if (this.intervaloGps) clearInterval(this.intervaloGps);
      this.intervaloGps = null;
      this.vehiculoOrigenRuta = null;
      this.capaRuta = null;
      this.mapa?.remove();
      this.mapa = null;
      this.vista = 'listado';
      this.router.navigateByUrl('/vehiculos/flota');
      return;
    }
    this.vista = this.vista === 'form' && this.editandoId && this.detalle ? 'detalle' : 'listado';
    if (this.vista === 'listado') { this.detalle = null; }
  }

  guardar(): void {
    const f = this.form;
    if (!f.veh_placa.trim() || !f.veh_marca.trim() || !f.veh_modelo.trim()) {
      this.toastService.advertencia('Completa placa, marca y modelo');
      return;
    }
    if (f.veh_tipo === 'ambulancia' && !f.veh_establecimiento_id) {
      this.toastService.advertencia('Selecciona el establecimiento de la ambulancia');
      return;
    }
    const datos: Record<string, unknown> = {
      ...f,
      veh_capacidad_pasajeros: f.veh_capacidad_pasajeros ?? '',
      veh_fecha_adquisicion: f.veh_fecha_adquisicion || '',
      veh_establecimiento_id: f.veh_establecimiento_id ?? ''
    };
    // Un vehículo asignado conserva su estado (lo controla el módulo de asignaciones).
    if (this.editandoId && (this.detalle?.veh_estado === 'asignado' || this.detalle?.mantenimiento_abierto)) { delete datos['veh_estado']; }
    if (!this.editandoId) { delete datos['veh_estado']; }

    this.guardando = true;
    const peticion = this.editandoId
      ? this.vehiculoService.actualizarVehiculo(this.editandoId, datos as Partial<Vehiculo>)
      : this.vehiculoService.crearVehiculo(datos as Partial<Vehiculo>);
    peticion.subscribe({
      next: v => {
        this.guardando = false;
        this.toastService.exito(this.editandoId ? 'Vehículo actualizado' : 'Vehículo registrado');
        this.cargar();
        if (this.editandoId) { this.verDetalle(v); } else { this.vista = 'listado'; }
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el vehículo');
      }
    });
  }
}
