import { Component, OnDestroy, OnInit } from '@angular/core';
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
  styleUrls: ['../vehiculos.shared.scss']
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

  private mapa: L.Map | null = null;
  private readonly destruir$ = new Subject<void>();

  detalle: VehiculoDetalle | null = null;
  editandoId: number | null = null;
  form = { ...FORM_VACIO };

  constructor(
    private vehiculoService: VehiculoService,
    private establecimientoService: EstablecimientoService,
    private authService: AuthService,
    private toastService: ToastService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  /** Sólo admin y transporte pueden escribir (el backend lo vuelve a validar). */
  get puedeGestionar(): boolean {
    return ['admin', 'transporte'].includes(this.authService.obtenerRolActual()?.rls_codigo ?? '');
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
        setTimeout(() => this.inicializarMapa(), 50);
      }
    });
    this.cargar();
    this.establecimientoService.listarEstablecimientos().subscribe(l => this.establecimientos = l);
  }

  ngOnDestroy(): void {
    this.mapa?.remove();
    this.destruir$.next();
    this.destruir$.complete();
  }

  cargar(): void {
    this.vehiculoService.listarVehiculos({
      q: this.busqueda.trim() || undefined,
      estado: this.filtroEstado || undefined,
      tipo: this.filtroCategoria === 'ambulancias' ? 'ambulancia' : undefined
    }).subscribe({
      next: lista => {
        this.vehiculos = lista;
        this.cargando = false;
        if (this.vista === 'mapa') setTimeout(() => this.inicializarMapa(), 50);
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

  cambiarCategoria(valor: unknown): void {
    const seleccion = (valor as CustomEvent<{ value?: string }>).detail?.value;
    this.filtroCategoria = seleccion === 'flota' || seleccion === 'ambulancias' ? seleccion : 'todos';
    this.cargar();
  }

  verMapa(): void {
    this.vista = 'mapa';
    this.vehiculoService.listarVehiculos().subscribe({
      next: lista => { this.vehiculos = lista; setTimeout(() => this.inicializarMapa(), 50); },
      error: () => this.toastService.error('No se pudo cargar la ubicación de la flota')
    });
  }

  private inicializarMapa(): void {
    this.mapa?.remove();
    this.mapa = null;
    const contenedor = document.getElementById('mapa-flota-unificada');
    if (!contenedor) return;
    const conUbicacion = this.vehiculosFiltrados.filter(v => v.veh_ubicacion_lat != null && v.veh_ubicacion_lng != null);
    const centroRegional = centroDeSede(this.authService.obtenerEstablecimientoOperacion());
    const primero = conUbicacion[0];
    const centro: [number, number] = centroRegional ?? (primero
      ? [primero.veh_ubicacion_lat!, primero.veh_ubicacion_lng!]
      : [-17, -65]);
    this.mapa = L.map(contenedor).setView(centro, centroRegional || primero ? 12 : 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
    }).addTo(this.mapa);
    conUbicacion.forEach(v => {
      const ambulancia = v.veh_tipo === 'ambulancia';
      L.circleMarker([v.veh_ubicacion_lat!, v.veh_ubicacion_lng!], {
        radius: 9, color: ambulancia ? '#C62828' : '#00796B', fillOpacity: 0.9
      }).addTo(this.mapa as L.Map)
        .bindPopup(`<strong>${v.veh_placa}</strong><br>${v.veh_marca} ${v.veh_modelo}<br>${ambulancia ? 'Ambulancia' : this.etiquetaTipo(v.veh_tipo)} · ${this.etiquetaEstado(v.veh_estado)}`);
    });
    if (!centroRegional && conUbicacion.length > 1) {
      this.mapa.fitBounds(conUbicacion.map(v => [v.veh_ubicacion_lat!, v.veh_ubicacion_lng!]) as [number, number][], { padding: [30, 30] });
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
